// Runs when the autocomplete button is clicked
document
	.getElementById("autcompleteApplication")
	.addEventListener("click", async () => {
		// Get the currently active browser tab
		const [tab] = await chrome.tabs.query({
			active: true,
			currentWindow: true,
		});

		// Retrieve data from profile and field_mappings
		const profile = await (
			await fetch(chrome.runtime.getURL("profile.json"))
		).json();

		const fieldMappings = await (
			await fetch(chrome.runtime.getURL("field_mappings.json"))
		).json();

		// Inject the script into the active tab and pass the profile and mappings
		await chrome.scripting.executeScript({
			target: { tabId: tab.id },
			args: [fieldMappings, profile],
			func: async (fieldMappings, profile) => {
				// Find a matching field mapping based on the element's attributes
				function findMapping(element, educationNum, experienceNum) {
					// Collect identifying attributes from the HTML element
					const attributes = [
						element.name,
						element.id,
						element.getAttribute("aria-label"),
					]
						.filter(Boolean)
						.map((attribute) => attribute.toLowerCase());

					// Check each mapping for a matching keyword
					for (const [mappingName, mapping] of Object.entries(
						fieldMappings,
					)) {
						if (
							mapping.keywords.some((keyword) =>
								attributes.some((attribute) =>
									new RegExp(keyword).test(attribute),
								),
							)
						) {
							// Retrieve the corresponding value from the profile using its path
							let value = mapping.path
								.split(".")
								.reduce(
									(currentPath, key) => currentPath[key],
									profile,
								);

							// Select the correct education entry
							if (mapping.path.startsWith("education.")) {
								value = value[educationNum];
							}

							// Select the correct work experience entry
							if (mapping.path.startsWith("experience.")) {
								value = value[experienceNum];
							}

							// Return the mapping name and corresponding profile value
							return { mappingName, value };
						}
					}
				}

				function waitForMatchingOption(values) {
					return new Promise((resolve) => {
						const normalizedValues = values.map((value) =>
							String(value).trim().toLowerCase(),
						);

						const observer = new MutationObserver(check);

						function check() {
							const options = [
								...document.querySelectorAll('[role="option"]'),
							].filter(
								(element) =>
									element.getClientRects().length > 0 &&
									getComputedStyle(element).visibility !==
										"hidden",
							);

							const matchingOption = options.find((option) =>
								normalizedValues.includes(
									option.textContent.trim().toLowerCase(),
								),
							);

							if (matchingOption) {
								observer.disconnect();
								resolve(matchingOption);
							}
						}

						observer.observe(document.body, {
							childList: true,
							subtree: true,
							attributes: true,
						});

						check();
					});
				}

				function waitForAdd(section) {
					return new Promise((resolve) => {
						const observer = new MutationObserver(() => {
							observer.disconnect();
							resolve();
						});

						observer.observe(section, {
							childList: true,
							subtree: true,
						});
					});
				}

				async function useSearchBox(searchBox, query) {
					const searchValue = Array.isArray(query) ? query[0] : query;

					searchBox.focus();

					const setter = Object.getOwnPropertyDescriptor(
						HTMLInputElement.prototype,
						"value",
					).set;

					setter.call(searchBox, searchValue);

					searchBox.dispatchEvent(
						new Event("input", { bubbles: true }),
					);

					searchBox.dispatchEvent(
						new KeyboardEvent("keydown", {
							key: "Enter",
							code: "Enter",
							keyCode: 13,
							which: 13,
							bubbles: true,
						}),
					);

					searchBox.dispatchEvent(
						new KeyboardEvent("keyup", {
							key: "Enter",
							code: "Enter",
							keyCode: 13,
							which: 13,
							bubbles: true,
						}),
					);

					// Find the exact matching school
					const matchingOption = await new Promise((resolve) => {
						const findOption = () => {
							const options = [
								...document.querySelectorAll(
									'[data-automation-id="promptOption"]',
								),
							];

							const match = options.find(
								(option) =>
									option.textContent.trim().toLowerCase() ===
									String(searchValue).trim().toLowerCase(),
							);

							if (match) {
								observer.disconnect();
								resolve(match);
							}
						};

						const observer = new MutationObserver(findOption);

						observer.observe(document.body, {
							childList: true,
							subtree: true,
						});

						findOption();
					});

					const menuItem = matchingOption.closest(
						'[data-automation-id="menuItem"]',
					);

					const leaf =
						menuItem?.querySelector(
							'[data-automation-id="promptLeafNode"]',
						) || matchingOption;

					leaf.scrollIntoView({
						block: "nearest",
					});

					leaf.click();
				}

				let section;
				let experienceContainers = [];
				let educationContainers = [];

				if (window.location.hostname.endsWith("myworkdayjobs.com")) {
					try {
						section = document.querySelector(
							'[aria-labelledby="Work-Experience-section"]',
						);

						const experienceCount =
							profile.experience.company.length;

						for (let i = 0; i < experienceCount; i++) {
							const addButton = section.querySelector(
								'[data-automation-id="add-button"]',
							);

							if (!addButton) break;

							const addPromise = waitForAdd(section);

							addButton.click();

							await Promise.race([
								addPromise,
								new Promise((resolve) =>
									setTimeout(resolve, 3000),
								),
							]);

							const container = document.querySelector(
								`[aria-labelledby="Work-Experience-${i + 1}-panel"]`,
							);

							if (!container) break;

							experienceContainers.push(container);

							await new Promise((resolve) =>
								setTimeout(resolve, 500),
							);
						}

						section = document.querySelector(
							'[aria-labelledby="Education-section"]',
						);

						const educationCount =
							profile.education.institution.length;

						for (let i = 0; i < educationCount; i++) {
							const addButton = section.querySelector(
								'[data-automation-id="add-button"]',
							);

							if (!addButton) break;

							const addPromise = waitForAdd(section);

							addButton.click();

							await Promise.race([
								addPromise,
								new Promise((resolve) =>
									setTimeout(resolve, 3000),
								),
							]);

							const container = document.querySelector(
								`[aria-labelledby="Education-${i + 1}-panel"]`,
							);

							if (!container) break;

							educationContainers.push(container);

							await new Promise((resolve) =>
								setTimeout(resolve, 500),
							);
						}
					} catch (error) {}
				}

				const selector =
					"input, select, textarea, button, [data-automation-id='multiselectInputContainer']";

				const processedElements = [];
				const pendingDropdowns = [];

				while (true) {
					const elements = document.querySelectorAll(selector);

					const element = [...elements].find(
						(element) => !processedElements.includes(element),
					);

					if (!element) break;

					processedElements.push(element);

					const experienceIndex = experienceContainers.findIndex(
						(container) => container.contains(element),
					);

					const educationIndex = educationContainers.findIndex(
						(container) => container.contains(element),
					);

					const result = findMapping(
						element,
						educationIndex,
						experienceIndex,
					);

					if (!result) continue;

					const { value } = result;

					// Handle multiselects
					if (
						element.matches(
							'input[data-uxi-widget-type="selectinput"][data-uxi-multiselect-id]',
						)
					) {
						await useSearchBox(element, value);

						continue;
					}

					// Handle radio buttons
					if (
						element.matches('[role="radio"], input[type="radio"]')
					) {
						const radioValue =
							element.value || element.textContent.trim();

						const values = Array.isArray(value) ? value : [value];

						if (
							values.some(
								(item) =>
									String(item).toLowerCase() ===
									String(radioValue).toLowerCase(),
							)
						) {
							element.click();
						}

						continue;
					}

					// Handle buttons
					if (element.tagName === "BUTTON") {
						const values = Array.isArray(value) ? value : [value];

						element.click();

						const matchingOption =
							await waitForMatchingOption(values);

						if (matchingOption) {
							matchingOption.click();
						} else {
							pendingDropdowns.push({
								mappingName: result.mappingName,
								value,
							});

							element.click();
						}

						continue;
					}

					// Handle checkboxes
					if (element.type === "checkbox") {
						element.checked = value === true || value === "true";

						element.dispatchEvent(
							new Event("change", { bubbles: true }),
						);

						continue;
					}

					// Handle everything else
					if (element.matches("input, select, textarea")) {
						if (element.type === "checkbox") {
							element.checked = Boolean(value);
						} else {
							element.value = value ?? "";
						}

						element.dispatchEvent(
							new Event("input", { bubbles: true }),
						);

						element.dispatchEvent(
							new Event("change", { bubbles: true }),
						);
					}
				}

				// Retry dropdowns that weren't ready earlier
				for (const { mappingName, value } of pendingDropdowns) {
					const button = [
						...document.querySelectorAll("button"),
					].find(
						(element) =>
							findMapping(element)?.mappingName === mappingName,
					);

					if (!button) continue;

					const values = Array.isArray(value) ? value : [value];

					button.click();

					const matchingOption = await waitForMatchingOption(values);

					if (matchingOption) {
						matchingOption.click();
					} else {
						button.click();
					}
				}
			},
		});
	});
