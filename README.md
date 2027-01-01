# Isla Village Bank

The book of a savings group. Members save at each meeting, borrow from the box, and share the profit at the end of the year. This app keeps the book and works out what everyone gets.

This is a demo project by IslaTech. The group in the example is invented. It has not been used by a real group.

## What it does

- A meeting on one page: savings, loan payments and fines for every member
- Loans with a limit, a day to pay back, and interest for every month that has begun
- Says how much should be in the box, and compares it with what you count
- The share-out: savings, a part of the profit, less what is still owed, with a list to print
- Starts the next year with the same members, and keeps the old one

What it is careful about:

- **Works without internet**, after the first visit. Nothing is sent anywhere
- **Exact to the last ngwee.** What everyone gets is always exactly what is in the box. A test tries this with 400 random years
- **No money that isn't there.** A loan can't be larger than what was in the box on that day, also if you add an entry for an earlier day
- **Nothing is deleted.** A mistake is cancelled with a reason, and stays visible
- **A meeting is saved as a whole,** or not at all

## Try it

Open the live demo: https://liljuice734-hue.github.io/isla-village-bank/

To run it on your own computer:

Needs Node.js 22 or newer. Nothing has to be installed.

```
npm start
```

Open the address it prints and choose **See an example**.

## The rules it follows

- Interest is charged on the day of the loan, and again for every month that begins after that. Paying on the last day of a month is in time
- It is charged on what is left of the loan, and never on interest
- A payment covers the interest first, then the loan
- The profit is the interest and the fines, less the group's expenses. It is divided by savings, or by savings and time

Every group has its own rules. Change the interest, the limit and the months under **Group**.

## Good to know

- It writes down money, and moves none. It is not a bank
- The book is on one phone. Save a copy after each meeting and send it to a second person. Two phones don't share a book by themselves
- The copy and the phone have no password of their own
- It does not handle a social fund, or a member who leaves during the year

## Tests

```
npm test
```
