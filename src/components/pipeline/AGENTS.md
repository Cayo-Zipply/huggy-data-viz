# Pipeline presentation

- MeetingCardChip renders the tested meetingCardChip helper using only the card's data_reuniao and mapped current stage; never persist it as a tag or change synchronization, so meeting labels remain presentation-only.
- Linkfy's link_reuniao is read-only: render its safe HTTP(S) link beside the meeting date and use buildLinkfyReuniaoMessage only when the Farol meeting count is zero; keep the duplicate-event warning without changing scheduling.- Auto-loss deadline and suggested loss motive come only from vw_perda_prazo via usePerdaPrazo (one query, passed down as a map); badge tiers, the quick filter and motive matching live in perdaPrazo with unit tests, and the frontend never marks a card lost because of the deadline (the database routine does).
