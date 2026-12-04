# STLA-TDM Language

STLA-TDM organizes calibration records and their original data.

## Language

**Project**:
A named space containing a test-data ledger and related materials, including test data, ECU coding files, and tutorials. Its ledger registers individual **Test records** and associates them with their original data.
_Avoid_: Vehicle model, VIN

**Project folder**:
A user-named folder within a **Project** for organizing materials, independent of test registration. It may contain subfolders without a fixed category-depth limit; its logical location and stable original-file storage identity are separate. It can also contain a logical placement of a record original: the upload remains owned by its Test record and uses the same bytes and identity from either route.
_Avoid_: Test category, required battery taxonomy

**Test records (试验登记)**:
A **Project**'s ledger: the list of its **Test records**, where new entries are registered. Together with **Project files**, it is one of the project's two views.
_Avoid_: Test Ledger as a workspace-wide page, test registration as a separate object

**Project files (项目文件)**:
A **Project**'s materials, organized in **Project folders**. Together with **Test records**, it is one of the project's two views.
_Avoid_: Project Resources

**Test data folder (试验数据)**:
The **Project folder** that every **Project** has from the start, where a **Test record**'s uploaded originals first appear in **Project files**. It can be renamed like any folder, and its originals can be moved to other folders while they still belong to their **Test record**.
_Avoid_: Record originals view, date folder

**Test category**:
A historical classification of **Tests**, with up to two levels, still carried by some older **Test records**. It is kept as record data only: nobody creates categories or browses by them.
_Avoid_: Battery configuration, required folder taxonomy, navigation tree

**Test**:
An activity named on **Test records**. The same test can produce multiple data entries across dates.

**Test record**:
One registered data entry (一笔数据) in a **Project**, with required vehicle identifier and test name, optional conditions and files, a **Submitting member**, and **Data validity**. A direct registration needs no category or test; optional fields left blank stay empty. Registering another data entry adds another record, and each entry may contain several files or archives.

**HV battery configuration**:
The high-voltage battery configuration associated with a **Test record**, recorded as a condition of that data entry. Changes to calibration or other conditions can be described in its Comment.

**Data validity**:
The judgment for an individual **Test record**, with three distinct states: pending, valid, and invalid. A newly registered entry starts as pending, and only its **Submitting member** can change its validity.

**Submitting member**:
The team member who creates a **Test record**, retained as its submission identity through later edits. The submitting member can differ from the optional executing engineer.

**Record history**:
The sequence of registration, field edits, **Data validity** changes, and file upload events for a **Test record**, identifying the operator and time and retaining field values before and after each edit. It is the only history people read; folder and file organization has no separate history view.
_Avoid_: Organization history, audit log
