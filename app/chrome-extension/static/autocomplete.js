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
			func: (profile) => {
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
					zipCode: {
						keywords: ["postalcode"],
						value: profile.personal.location.zipCode,
					},
				};

				const fields = document.querySelectorAll(
					"input, select, textarea",
				);

				fields.forEach((field) => {
					const attributes = [
						field.name,
						field.id,
						field.placeholder,
						field.labels?.[0]?.textContent,
					]
						.join(" ")
						.toLowerCase();

					for (const mapping of Object.values(fieldMappings)) {
						if (
							mapping.keywords.some((keyword) =>
								attributes.includes(keyword),
							)
						) {
							field.value = mapping.value;
							break;
						}
					}
				});
			},
		});
	});
