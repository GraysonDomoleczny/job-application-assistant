document
	.getElementById("autcompleteApplication")
	.addEventListener("click", async () => {
		const [tab] = await chrome.tabs.query({
			active: true,
			currentWindow: true,
		});

		let profile = null;

		async function loadProfile() {
			const response = await fetch(chrome.runtime.getURL("profile.json"));

			profile = await response.json();
		}

		await loadProfile();

		await chrome.scripting.executeScript({
			target: { tabId: tab.id },
			args: [profile],
			func: async (profile) => {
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

				const fieldMappings = {
					firstName: {
						keywords: ["firstname"],
						value: profile.personal.firstName,
					},
					middleName: {
						keywords: ["middlename"],
						value: profile.personal.middleName,
					},
					lastName: {
						keywords: ["lastname"],
						value: profile.personal.lastName,
					},
					addressLine1: {
						keywords: ["addressline1"],
						value: profile.personal.location.addressLine1,
					},
					city: {
						keywords: ["city"],
						value: profile.personal.location.city,
					},
					state: {
						keywords: ["countryregion"],
						value: profile.personal.location.state,
					},
					zipCode: {
						keywords: ["postalcode"],
						value: profile.personal.location.zipCode,
					},
					referralSource: {
						keywords: ["source"],
						value: profile.miscellaneous.referralSource,
					},
				};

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
							field.value = mapping.value;

							break;
						} else if (
							field.tagName === "BUTTON" &&
							mapping.keywords.some((keyword) =>
								attributes.includes(keyword),
							)
						) {
							field.click();

							const options = await waitForOptions();

							const values = Array.isArray(mapping.value)
								? mapping.value
								: [mapping.value];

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
