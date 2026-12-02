# UI checklist

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

## Layout and typography

- [x] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: all sizes use `--space-*` and `--text-*` tokens from `public/assets/style.css`.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: DevTools device mode at each width on `/events`, `/event-signups` and `/admin/users`; tables turn into cards under 520 px.
- [x] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: Slow 4G reload; the header has a fixed `min-height` and a skeleton holds the list's place.

## The four states, on every screen

A screen that only handles "it worked" is a screen that lies to the user on the day it matters.

- [x] **Loading.** Something tells the user the app is working, within about 100 ms.
  - how I checked: Slow 4G in DevTools; every list screen shows a skeleton with "Loading…".
- [x] **Empty.** The screen says what this list is for and what to do next, instead of showing nothing.
  - how I checked: a new event with no sign-ups on `/event-signups`; `/events` with no upcoming events.
- [x] **Error.** A sentence a person can read. Never a raw JSON body, never a stack trace, never just "Error".
  - how I checked: blocked the API request in DevTools; the page shows a readable message.
- [x] **Success.** The user can see that what they did took effect, without reloading the page to find out.
  - how I checked: Sign Up, Withdraw, Save role and Remove member show a message and update the page.

## Keyboard and accessibility

- [x] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: Tab and Enter only: sign in → open an event → Sign Up → Log Out.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - how I checked: tabbed through every page; `:focus-visible` outline in `style.css`.
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: Chrome Lighthouse 13.5 → Accessibility on `/events`, light and dark mode: contrast passed.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: every input has a `<label for>`; the role selects on `/admin/users` have a hidden (`sr-only`) label; Lighthouse "Form elements have associated labels" passed.
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: every page has `<html lang="en">` and its own `<title>`; Lighthouse passed both.
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: DevTools → Computed shows buttons and the theme toggle at 44 px or more; Lighthouse "Touch targets have sufficient size" passed.

## The model feature

- [x] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: uploaded a poster on `/event`; the upload is disabled with a thinking message until the answer comes.
- [x] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: without a working key the note "Could not read the poster. Please type the details" appears and the form can still be filled and saved.
- [x] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: filled fields get a "suggested" badge, which disappears when I edit the field; nothing is saved until I press Save.

## Decisions

- [x] **Dark mode, or a written decision not to have one.**
  - what I decided and why: dark mode with a soft slate palette; it follows the system setting, and a round toggle in the header overrides it.

## Evidence

The four states of `/event-signups`, screenshots in `docs/ui/`:

![loading](ui/loading.png)
![content](ui/success.png)
![empty](ui/empty.png)
![error](ui/error.png)