# Pipeline presentation

- MeetingCardChip renders the tested meetingCardChip helper using only the card's data_reuniao and mapped current stage; never persist it as a tag or change synchronization, so meeting labels remain presentation-only.
- Linkfy's link_reuniao is read-only: render its safe HTTP(S) link beside the meeting date and use buildLinkfyReuniaoMessage only when the Farol meeting count is zero; keep the duplicate-event warning without changing scheduling.