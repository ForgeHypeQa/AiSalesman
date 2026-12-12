# How the demo assistant decides a reply

Code: [`demo/js/ai.js`](../demo/js/ai.js). It is a rule-based stand-in for the real AI model, so the
demo shows the intended behaviour without a backend.

In this order:

1. **Order in progress.** It reads the size, then name, phone and address (typed in one message,
   from the form, or as a voice note), then the confirmation.
2. **Saved replies** from the AI training page. If the message contains the trigger words, the saved
   answer is sent word for word.
3. **Hand-over rules.** An upset customer, a request for a person, or a discount request goes to the
   team. The discount and upset rules can be switched off on the AI training page.
4. **Catalog.** Price, stock and sizes of the piece being discussed, found by product code (A101),
   name or colour. These always come from Products, never from a saved reply.
5. **Shop facts.** Delivery charges and time, payment, returns, opening hours, address.
6. **Anything else.** It says it isn't sure, hands the chat to the team, and lists the question under
   *Questions it couldn't answer*. When a team member answers in the inbox, that answer becomes a
   draft to approve on the AI training page.

Replies follow the customer's language: Bangla script, Banglish or English, or a fixed language set
on the AI training page.

## Where the merchant enters answers

AI training page:

- **Answers to check:** drafts from old chats and from inbox replies. Approve, edit or discard.
- **Questions it couldn't answer:** type the answer once and it is used from then on.
- **Saved replies:** trigger words and the answer, each with an on/off switch.
- **Shop facts:** delivery, payment, returns, hours.
- **Assistant:** name, reply language, how it addresses customers, greeting, on/off.
- **Channels and rules:** per-channel switch, hand-over rules.
- **Practice:** test a message without touching a real chat.
