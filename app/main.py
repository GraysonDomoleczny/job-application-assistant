from fastapi import FastAPI
from app.google_api_access.google_doc_access import google_doc_access
from app.google_api_access.google_sheet_access import google_sheet_access
from app.ollama_generation import ollama_generation
import webbrowser
from datetime import date
from dotenv import load_dotenv
import os

load_dotenv()
app = FastAPI()


@app.get("/personal")
def get_personal():
    return {
        "username": os.getenv("JOB_USERNAME"),
        "password": os.getenv("JOB_PASSWORD"),
        "address1": os.getenv("JOB_ADDRESS_1"),
        "address2": os.getenv("JOB_ADDRESS_2"),
        "city": os.getenv("JOB_CITY"),
        "zipcode": os.getenv("JOB_ZIPCODE"),
    }


@app.post("/")
async def recieve_job(job: dict):
    if job["action"] == "generateLetter":
        doc_service, doc_id = google_doc_access(job)

        webbrowser.open(f"https://docs.google.com/document/d/{doc_id}/edit")

        description, key_words = ollama_generation(job["description"])

        if job["address"] != "Not Found":
            job["address"] = " "

        date_today = date.today().strftime("%B %d, %Y")

        # Updates cover letter information
        doc_service.documents().batchUpdate(
            documentId=doc_id,
            body={
                "requests": [
                    # Job description
                    {"insertText": {"location": {"index": 275}, "text": description}},
                    # job title
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 242, "endIndex": 256}
                        }
                    },
                    {"insertText": {"location": {"index": 242}, "text": job["title"]}},
                    # Job location
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 222, "endIndex": 236}
                        }
                    },
                    {
                        "insertText": {
                            "location": {"index": 222},
                            "text": job["location"],
                        }
                    },
                    # Job address
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 207, "endIndex": 222}
                        }
                    },
                    # Job organization
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 194, "endIndex": 206}
                        }
                    },
                    {
                        "insertText": {
                            "location": {"index": 194},
                            "text": job["organization"],
                        }
                    },
                    # Todays data
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 177, "endIndex": 193}
                        }
                    },
                    {"insertText": {"location": {"index": 177}, "text": date_today}},
                    # Key words
                    {
                        "deleteContentRange": {
                            "range": {"startIndex": 20, "endIndex": 51}
                        }
                    },
                    {"insertText": {"location": {"index": 20}, "text": key_words}},
                ]
            },
        ).execute()

    elif job["action"] == "logToSpreadsheet":
        sheet_service, sheet_id = google_sheet_access()

        sheet_response = (
            sheet_service.spreadsheets()
            .values()
            .append(
                spreadsheetId=sheet_id,
                range="Sheet1!A:B",
                valueInputOption="USER_ENTERED",
                insertDataOption="INSERT_ROWS",
                body={"values": [[job["organization"], job["title"]]]},
            )
            .execute()
        )

        sheet_range = sheet_response["updates"]["updatedRange"]

        sheet_verification = (
            sheet_service.spreadsheets()
            .values()
            .get(
                spreadsheetId=sheet_id,
                range=sheet_range,
            )
            .execute()
        )

        verification_values = sheet_verification["values"][0]
        print(sheet_verification)
        return {
            "sheet_verification": f"{verification_values[0]} | {verification_values[1]}"
        }

    elif job["action"] == "isInSpreadsheet":
        print("recieved")
        sheet_service, sheet_id = google_sheet_access()

        sheet_data = (
            sheet_service.spreadsheets()
            .values()
            .get(spreadsheetId=sheet_id, range="Sheet1!A:B")
            .execute()
        )

        sheet_entries = [
            entry[1]
            for entry in sheet_data["values"]
            if entry[0] == job["organization"]
        ]

        already_applied = "Yes" if job["title"] in sheet_entries else "No"

        return {"sheet_entries": sheet_entries, "already_applied": already_applied}
