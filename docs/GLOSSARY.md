# STLA-TDM Language

STLA-TDM organizes calibration records and their original data.

## Language

**Project**:
A named workspace for related calibration work, records and materials. A project name can be any name the team uses for the work.
_Avoid_: Vehicle model, VIN

**Test record**:
One independent data entry submitted to a **Project**, identified by its vehicle identifier and test name. Entries with the same vehicle, name or date remain independent. A data capture is not merged into another entry merely because it belongs to the same execution.
_Avoid_: One execution, dataset

**Test name**:
The activity label on a **Test record**. Repeating a name does not combine records.

**Vehicle identifier**:
The team's identifier for the vehicle associated with a **Test record**, including historical full VINs.

**Test category**:
A historical project classification of **Tests**, with up to two levels. A category with no children is a leaf category. Categories are retained for older records and navigation; choosing one is not required to browse a project's records.
_Avoid_: Battery configuration, required folder taxonomy

**Test**:
A named activity grouped under a historical leaf **Test category**. Existing tests remain available for compatibility; a project ledger presents their records as independent entries.
