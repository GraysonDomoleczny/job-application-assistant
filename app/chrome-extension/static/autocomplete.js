document
	.getElementById("autcompleteApplication")
	.addEventListener("click", async () => {
		const [tab] = await chrome.tabs.query({
			active: true,
			currentWindow: true,
		});

		const profileResponse = await fetch(
			chrome.runtime.getURL("profile.json"),
		);
		const profile = await profileResponse.json();

		const mappingResponse = await fetch(
			chrome.runtime.getURL("field_mappings.json"),
		);
		const fieldMappings = await mappingResponse.json();

		await chrome.scripting.executeScript({
			target: { tabId: tab.id },
			args: [fieldMappings, profile],
			func: async (fieldMappings, profile) => {
				function getValue(object, path) {
					return path
						.split(".")
						.reduce((current, key) => current[key], object);
				}

				function getAttributes(attribute) {
					return [
						attribute.name,
						attribute.id,
						attribute.placeholder,
						attribute.labels?.[0]?.textContent,
					]
						.join(" ")
						.toLowerCase();
				}

				function waitForOptions(
					index = null,
					searchBox = false,
					listboxId = null,
				) {
					return new Promise((resolve) => {
						const isVisible = (el) => {
							const style = getComputedStyle(el);

							return (
								el.getClientRects().length > 0 &&
								style.visibility !== "hidden" &&
								style.opacity !== "0"
							);
						};

						const check = () => {
							const element = searchBox
								? [
										...document.querySelectorAll(
											'[data-automation-id="searchBox"]',
										),
									].filter(isVisible)[index]
								: [
										...document.querySelectorAll(
											'[role="option"]',
										),
									].filter(isVisible);

							if (
								!element ||
								(Array.isArray(element) && !element.length)
							)
								return;

							observer.disconnect();
							resolve(element);
						};

						const observer = new MutationObserver(check);

						observer.observe(document.body, {
							childList: true,
							subtree: true,
							attributes: true,
						});

						check();
					});
				}

				function useSearchBox(searchBox, query) {
					searchBox.focus();

					const setter = Object.getOwnPropertyDescriptor(
						HTMLInputElement.prototype,
						"value",
					).set;

					setter.call(searchBox, query);
					searchBox.dispatchEvent(
						new Event("input", { bubbles: true }),
					);

					searchBox.dispatchEvent(
						new KeyboardEvent("keydown", {
							key: "Enter",
							code: "Enter",
							bubbles: true,
						}),
					);

					searchBox.dispatchEvent(
						new KeyboardEvent("keyup", {
							key: "Enter",
							code: "Enter",
							bubbles: true,
						}),
					);
				}

				const fields = document.querySelectorAll(
					"input, select, textarea, button",
				);

				const containers = document.querySelectorAll(
					'[data-automation-id="multiselectInputContainer"]',
				);

				for (const [i, container] of containers.entries()) {
					container.click();

					const searchBox = await waitForOptions(i, true);
					const attributes = getAttributes(searchBox);

					if (attributes.includes("source--source")) {
						useSearchBox(searchBox, "LinkedIn");

						continue;
					}
					if (attributes.includes("phonenumber--countryphonecode")) {
						useSearchBox(
							searchBox,
							"United States of America (+1)",
						);

						continue;
					}
				}

				for (const field of fields) {
					const attributes = getAttributes(field);

					for (const mapping of Object.values(fieldMappings)) {
						if (
							["INPUT", "SELECT", "TEXTAREA"].includes(
								field.tagName,
							) &&
							mapping.keywords.some((keyword) =>
								attributes.includes(keyword),
							)
						) {
							const value = getValue(profile, mapping.path);

							field.value = value;
							field.dispatchEvent(
								new Event("input", { bubbles: true }),
							);
							field.dispatchEvent(
								new Event("change", { bubbles: true }),
							);

							break;
						} else if (
							field.tagName === "BUTTON" &&
							mapping.keywords.some((keyword) =>
								attributes.includes(keyword),
							)
						) {
							const value = getValue(profile, mapping.path);

							field.click();

							const options = await waitForOptions();

							const values = Array.isArray(value)
								? value
								: [value];

							const matchingOption = [...options].find((option) =>
								values.some(
									(value) =>
										option.textContent.trim() === value,
								),
							);

							matchingOption?.click();

							break;
						}
					}
				}
			},
		});
	});
