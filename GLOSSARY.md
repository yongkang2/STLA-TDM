# STLA-TDM Language

STLA-TDM organizes calibration records and their original data.

## Language

**Project**:
A named workspace for related calibration work. A project name can be any name the team uses for the work.
_Avoid_: Vehicle model, VIN

**Test category**:
A project-specific classification for **Tests**, with up to two levels. A category with no children is a leaf category.
_Avoid_: A separate test-type field

**Test**:
A named activity in one leaf **Test category**. Each name identifies one test within that category. A test can accumulate multiple **Test records**.

**Test record**:
One registration of work done for a **Test**, with its date, executing engineer, vehicle model, VIN and original results. Several data captures that form one execution belong to the same record.
