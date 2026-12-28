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

				function getMapping(attributes) {
					const matchingEntry = Object.entries(fieldMappings).find(
						([, mapping]) =>
							mapping.keywords.length > 0 &&
							mapping.keywords.some((keyword) =>
								attributes.includes(keyword),
							),
					);

					if (!matchingEntry) return null;

					const [mappingName, mapping] = matchingEntry;
					const value = getValue(profile, mapping.path);

					return { mappingName, mapping, value };
				}

				function waitForOptions(index = null, searchBox = false) {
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

				const elements = document.querySelectorAll(
					"input, select, textarea, button, [data-automation-id='multiselectInputContainer']",
				);

				let multiselectIndex = 0;

				for (const element of elements) {
					const attributes = getAttributes(element);

					// 1. Handle multiselect containers
					if (
						element.matches(
							'[data-automation-id="multiselectInputContainer"]',
						)
					) {
						element.click();

						const searchBox = await waitForOptions(
							multiselectIndex++,
							true,
						);

						const result = getMapping(getAttributes(searchBox));

						if (!result) continue;

						const { value } = result;

						useSearchBox(searchBox, value);

						continue;
					}

					// 2. Find the matching mapping
					const result = getMapping(attributes);

					if (!result) continue;

					const { mappingName, mapping, value } = result;

					// 3. Handle radio buttons
					if (element.type === "radio") {
						if (String(element.value) === String(value)) {
							element.click();
						}

						continue;
					}

					// 4. Handle buttons
					if (element.tagName === "BUTTON") {
						element.click();

						const options = await waitForOptions();

						const values = Array.isArray(value) ? value : [value];

						const matchingOption = [...options].find((option) =>
							values.some(
								(value) => option.textContent.trim() === value,
							),
						);

						matchingOption?.click();

						continue;
					}

					// 5. Handle everything else
					if (
						["INPUT", "SELECT", "TEXTAREA"].includes(
							element.tagName,
						)
					) {
						element.value = value ?? "";

						element.dispatchEvent(
							new Event("input", { bubbles: true }),
						);

						element.dispatchEvent(
							new Event("change", { bubbles: true }),
						);
					}
				}
			},
		});
	});
