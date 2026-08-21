# Design a Complete Mobile-First Task Tracker PWA

Create a modern, clean, production-ready task tracking application optimized for mobile devices first and desktop second.

The application should feel lightweight, professional, trustworthy, and easy to use for daily operational work.

Prioritize usability, speed, readability, and accessibility over visual complexity.

---

# Responsive Layout

- Mobile-first design.
- Responsive for tablet and desktop.
- Maximum content width: **800px**.
- Center all content on screens wider than 800px.
- Comfortable whitespace on desktop.
- Touch-friendly controls throughout.
- Large, crisp, highly readable typography suitable for older users.
- Light theme only.
- No dark mode.
- Clean white surfaces with subtle shadows.

---

# Workflow Statuses

A task can only have one status at a time.

Available statuses:

- new
- started
- image_sent
- image_received
- data_sent
- data_received
- matcher_sent
- matcher_received
- matched
- handshake_done
- we_rejected
- they_rejected
- timeout

---

# Status Styling

## Success Status

**handshake_done**

Visual treatment:

- Soft green background
- Green status badge
- Green accent indicators
- Clearly recognizable as completed successfully

## Failure Statuses

- we_rejected
- they_rejected
- timeout

Visual treatment:

- Soft red background
- Red status badge
- Red accent indicators

## In Progress Statuses

All remaining statuses should use neutral or soft blue status chips.

---

# Home Page

The home page is the primary user workflow screen.

## Header

Display:

- Application title: "Task Tracker"
- Total task count

Keep header compact and clean.

---

## Search

Provide a prominent search field.

Requirements:

- Instant search while typing
- Search by task number
- Search by task name
- No submit button required

---

## Status Filter

Provide a dropdown filter.

Options:

- All
- new
- started
- image_sent
- image_received
- data_sent
- data_received
- matcher_sent
- matcher_received
- matched
- handshake_done
- we_rejected
- they_rejected
- timeout

Search and filtering should work together.

---

## New Task Action

Provide a highly visible call-to-action for creating tasks.

Options:

- Floating Action Button (preferred)
- Sticky footer button
- Prominent top action button

Label:

"New Task"

Should always be easy to discover.

---

## Task List

Display tasks ordered by:

**Most recently updated first**

Each task card should display:

- Number
- Name
- Job
- Status
- Last Updated

Use colored status badges.

Cards should be compact but highly scannable.

Provide:

- Hover states for desktop
- Press states for mobile

Selecting a card opens task details.

---

# Create Task Page

Page title:

"New Task"

## Fields

### Status

Type: Dropdown

Default value:

- new

User can change it.

### Number

Type: Text Input

Requirements:

- Mandatory
- User entered
- Must be unique

### Name

Type: Text Input

Requirements:

- Mandatory

### Job

Type: Text Input

Requirements:

- Optional

### Date

Type: Date Picker

Requirements:

- Optional

### Misc

Type: Multiline Text Area

Requirements:

- Optional

---

## Validation

Required fields:

- Number
- Name

Show validation messages directly below fields.

Use friendly error messages.

---

## Actions

Primary:

- Create Task

Secondary:

- Cancel

---

# Task Details Page

Purpose:

Read-only view of a task.

Display:

- Number
- Name
- Job
- Date
- Misc
- Status
- Last Updated

Use clean spacing and large readable labels.

---

## Actions

Primary actions:

- Edit Task
- Delete Task

Delete should require confirmation before removal.

---

# Edit Task Page

Allow editing of:

- Status
- Number
- Name
- Job
- Date
- Misc

Actions:

- Save Changes
- Cancel

---

# Accessibility Requirements

- Text must be highly readable.
- Strong contrast ratios.
- Minimum touch target size: 48px.
- Proper form labels.
- Good keyboard navigation on desktop.
- Status should never rely on color alone.
- Every status indicator must contain text labels.

---

# Visual Design Direction

Create a polished interface inspired by:

- Linear
- Notion
- Modern iOS forms
- Stripe dashboard simplicity

Use:

- Soft light background
- White cards
- Subtle shadows
- Thin borders
- Rounded corners (12px-16px)
- Consistent spacing system
- Professional typography

Avoid:

- Charts
- Analytics dashboards
- Excessive animations
- Visual clutter

---

# UX Goals

The application should feel:

- Fast
- Professional
- Clean
- Reliable
- Easy to learn
- Comfortable for frequent use

All common actions should be achievable with one hand on mobile devices.

Design complete mobile and desktop views and provide your best UX solution for a production-ready customer-facing PWA.