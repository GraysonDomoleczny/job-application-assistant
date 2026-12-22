let profile = null;

async function loadProfile() {
	const response = await fetch(chrome.runtime.getURL("profile.json"));

	profile = await response.json();
}

loadProfile();

async function copyToClipboard(value) {
	await navigator.clipboard.writeText(value);
}

const clipboardButtons = {
	linkedinToClipboard: () => profile.personal.links.linkedin,
	githubToClipboard: () => profile.personal.links.github,
	lewisDescToClipboard: () => profile.education[0].summary,
	codDescToClipboard: () => profile.education[1].summary,
	reyesAddressToClipboard: () =>
		[
			profile.experience[0].location.addressLine1,
			profile.experience[0].location.addressLine2,
			profile.experience[0].location.city,
			profile.experience[0].location.state,
			profile.experience[0].location.zipCode,
			profile.experience[0].location.country,
		]
			.filter(Boolean)
			.join(", "),
	reyesResponsibilitiesToClipboard: () =>
		profile.experience[0].responsibilities,
	reyesDescriptionToClipboard: () => profile.experience[0].summary,
};

Object.entries(clipboardButtons).forEach(([id, getValue]) => {
	document.getElementById(id).addEventListener("click", () => {
		copyToClipboard(getValue());
	});
});
