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
						.reduce((current, key) => current?.[key], object);
				}

				function getAttributes(element) {
					return [
						element.getAttribute("name"),
						element.id,
						element.getAttribute("placeholder"),
						element.labels?.[0]?.textContent,
						element.getAttribute("aria-label"),
					]
						.filter(Boolean)
						.join(" ")
						.toLowerCase();
				}

				function getMapping(attributes) {
					for (const [mappingName, mapping] of Object.entries(
						fieldMappings,
					)) {
						if (
							mapping.keywords?.some((keyword) =>
								attributes.includes(keyword.toLowerCase()),
							)
						) {
							return {
								mappingName,
								value: getValue(profile, mapping.path),
							};
						}
					}

					return null;
				}

				function waitForMatchingOption(values, timeout = 5000) {
					return new Promise((resolve) => {
						const normalizedValues = values.map((value) =>
							String(value).trim().toLowerCase(),
						);

						const observer = new MutationObserver(check);

						const timer = setTimeout(() => {
							observer.disconnect();
							resolve(null);
						}, timeout);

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
								clearTimeout(timer);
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

				async function useSearchBox(searchBox, query) {
					searchBox.focus();

					const setter = Object.getOwnPropertyDescriptor(
						HTMLInputElement.prototype,
						"value",
					).set;

					setter.call(
						searchBox,
						Array.isArray(query) ? query[0] : query,
					);

					searchBox.dispatchEvent(
						new Event("input", { bubbles: true }),
					);

					await new Promise((resolve) => setTimeout(resolve, 300));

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

					const result = getMapping(getAttributes(element));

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
							getMapping(getAttributes(element))?.mappingName ===
							mappingName,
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
