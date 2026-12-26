# Student data mapping

This is a planning reference. The Android app currently stores data locally and does not sync.

| Website field | Android field | Notes |
| --- | --- | --- |
| Course.code / title | WorkspaceEntry.title / course | Local course entries use code as title. |
| Course.lecturer | WorkspaceEntry.detail | Color and credits are not represented locally. |
| Assignment.title / completed | WorkspaceEntry.title / done | Course currently stored as text; website uses courseId. |
| Assignment.dueAt | WorkspaceEntry.date | Android currently retains the date only. |
| TimetableEntry.title / dayOfWeek | ClassBlock.title / day | Both use Monday = 1. |
| TimetableEntry.startTime / endTime | ClassBlock.start / end | Convert between clock time and minutes after midnight. |
| TimetableEntry.location | ClassBlock.room | Course association and lecturer are missing locally. |
| StudyNote.title / body | WorkspaceEntry.title / detail | Subject and courseId need representation. |
| CalendarEvent.title / date | WorkspaceEntry.title / date | Event kind needs representation. Exams also use a separate local list. |
| AcademicRecord.courseCode / gradePoints / creditUnits | WorkspaceEntry.title / points / credits | Semester currently stored as text; website uses termId. |

Before two-way sync, local records need stable website IDs, full timestamps where applicable, and a way to represent edits and deletions. Keep academic terms and course relationships intact. CGPA is calculated from records.
