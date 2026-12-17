document
	.getElementById("autcompleteApplication")
	.addEventListener("click", () => {
		inputs.forEach((input) => {
			console.log(input.parentElement.parentElement.textContent);
		});
	});
