namespace StlaTdm.Api;

// Stable error codes: the browser handles each code separately. Regenerate browser codes with node scripts/checks/error-codes.mjs.
public static class ErrorCodes
{
    public const string ProjectRecycled = "project-recycled";
    public const string SharedDisconnected = "shared-disconnected";
    public const string SharedPathInvalid = "shared-path-invalid";
    public const string SharedPermissionDenied = "shared-permission-denied";
    public const string UnsupportedFormat = "unsupported-format";
    public const string TeamNotFound = "team-not-found";
    public const string TeamExists = "team-exists";
    public const string DeviceNotApproved = "device-not-approved";
    public const string AlreadyApproved = "already-approved";
    public const string LastAdmin = "last-admin";
    public const string RosterCorrupt = "roster-corrupt";
    public const string LogCorrupt = "log-corrupt";
    public const string Archived = "archived";
    public const string LockBusy = "lock-busy";
    public const string NameInvalid = "name-invalid";
    public const string FieldInvalid = "field-invalid";
    public const string CategoryNotLeaf = "category-not-leaf";
    public const string CategoryDepth = "category-depth";
    public const string CategoryHasTests = "category-has-tests";
    public const string PathInvalid = "path-invalid";
    public const string UploadSourceChanged = "upload-source-changed";
    public const string UploadIncomplete = "upload-incomplete";
    public const string StagingMissing = "staging-missing";
    public const string Withdrawn = "withdrawn";
    public const string Forbidden = "forbidden";
    public const string VersionConflict = "version-conflict";
    public const string NameConflict = "name-conflict";
    public const string NotFound = "not-found";
    public const string InvalidTarget = "invalid-target";
    public const string RecordOriginal = "record-original";
    public const string Unauthenticated = "unauthenticated";
    public const string InvalidCredentials = "invalid-credentials";
    public const string TooManyAttempts = "too-many-attempts";
    public const string UsernameInvalid = "username-invalid";
    public const string UsernameTaken = "username-taken";
    public const string DisplayNameInvalid = "display-name-invalid";
    public const string PasswordTooShort = "password-too-short";
    public const string LocaleInvalid = "locale-invalid";
    public const string RecoveryFailed = "recovery-failed";
    public const string RecoveryMode = "recovery-mode";
}

public sealed record ApiErrorBody(string Code, string Message, string? Field = null);

public static class ApiResults
{
    public static IResult Error(int status, string code, string message, string? field = null) =>
        Results.Json(new ApiErrorBody(code, message, field), statusCode: status);
}
