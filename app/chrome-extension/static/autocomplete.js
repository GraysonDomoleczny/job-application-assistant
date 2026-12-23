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

				function waitForOptions(timeout = 3000) {
					return new Promise((resolve, reject) => {
						const observer = new MutationObserver(() => {
							const options = [
								...document.querySelectorAll('[role="option"]'),
							];

							const visibleOptions = options.filter(
								(option) => option.getClientRects().length > 0,
							);

							if (visibleOptions.length > 0) {
								clearTimeout(timer);
								observer.disconnect();
								resolve(visibleOptions);
							}
						});

						const timer = setTimeout(() => {
							observer.disconnect();
							reject(
								new Error("Dropdown options did not appear."),
							);
						}, timeout);

						observer.observe(document.body, {
							childList: true,
							subtree: true,
							attributes: true,
							attributeFilter: ["class", "style", "aria-hidden"],
						});
					});
				}

				const fields = document.querySelectorAll(
					"input, select, textarea, button",
				);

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
