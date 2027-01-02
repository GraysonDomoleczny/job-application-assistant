let job_posting;
const ignored_jobs = [
	"TalentHop",
	"Remote Hunter",
	"Torentify",
	"AgileGrid Solutions",
	"TaskVerse",
	"Haystack",
	"Talemexa",
	"Motion Recruitment",
	"Netrolynx AI",
	"RecruiterForge",
	"Ladders",
	"Archer",
	"Navokaar",
	"Remolite",
	"TalentAlly",
	"Superworq",
	"Underdog: Verified engineers. Interview-ready. Searching confidentially. And companies apply to you",
	"Swooped",
];

// Gets the active tab ID, and the domain of the current webpage.
chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
	const tabId = tabs[0].id;
	const domain = new URL(tabs[0].url).hostname;

	if (domain.endsWith("linkedin.com")) {
		const results = await chrome.scripting.executeScript({
			target: { tabId },
			args: [ignored_jobs],
			func: (ignored_jobs) => {
				const cards = document.querySelectorAll(
					'[componentkey*="job-card-component-ref-"]:not([tabindex="0"])',
				);

				cards.forEach((card) => {
					if (
						ignored_jobs.some((job) =>
							card.textContent.includes(job),
						)
					) {
						card.style.display = "none";
					}
				});

				const address =
					document.querySelector("asdasdasdasdasd")?.innerText ??
					"Not Found";

				const description =
					document.querySelector(
						'[data-testid="expandable-text-box"]',
					)?.innerText ?? "Not Found";

				// Breaks apart data and finds index where location is present then extracts location from string
				const locationInfo =
					document.querySelector("[data-sdui-screen]")?.innerText ??
					"";
				const locationSegment = locationInfo
					.split("\n\n")
					.find((line) => line.includes("people clicked apply"));
				const location =
					locationSegment?.split(/[·]/)[0].trim() ?? "Not Found";

				const organization =
					document.querySelector('[aria-label^="Company, "]')
						?.innerText ?? "Not Found";

				const title =
					document.querySelector('[href*="/jobs/view/"]')
						?.innerText ?? "Not Found";

				return {
					address,
					description,
					location,
					organization,
					title,
				};
			},
		});
		job_posting = results[0].result;
		isInSpreadsheet();
	}
});

async function isInSpreadsheet() {
	job_posting.action = "isInSpreadsheet";

	const sheet_entries_data = await sendData();

	let container;

	container = document.getElementById("sheetEntries");
	container.innerHTML = "";

	sheet_entries_data.sheet_entries.forEach((entry) => {
		const li = document.createElement("li");
		li.textContent = entry;
		container.appendChild(li);
	});

	container = document.getElementById("alreadyApplied");
	const div = document.createElement("div");
	div.textContent = `Already Applied: ${sheet_entries_data.already_applied}`;
	container.appendChild(div);
}

// Sends job data to the local Python backend as a POST request.
async function sendData() {
	const response = await fetch("http://127.0.0.1:8000/", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(job_posting),
	});

	return await response.json();
}

// Handles button clicks by specifying the requested action and sending the job data.
document.getElementById("generateLetter").addEventListener("click", () => {
	job_posting.action = "generateLetter";
	sendData();
});

document
	.getElementById("logToSpreadsheet")
	.addEventListener("click", async () => {
		job_posting.action = "logToSpreadsheet";
		const result = await sendData();

		const container = document.getElementById("sheetVerification");
		container.innerHTML = "";
		container.textContent = `Successfully Logged: ${result.sheet_verification}`;
	});
