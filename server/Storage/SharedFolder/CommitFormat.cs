using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text.Json;

namespace StlaTdm.Api.Storage.SharedFolder;

// One published change. Receipts form a gap-free chain per scope: Seq counts 1, 2, 3, ...
public sealed record CommitRecord(
    long Seq,
    string OpId,
    string Action,
    string TargetId,
    string Digest,
    string Actor,
    string? TakenOverBy,
    DateTimeOffset At);

public enum CommitLogState
{
    Ok,
    // The last record was cut off mid-write. Nothing after it was ever acknowledged, so it is safe to drop.
    TornTail,
    // A record in the middle is damaged or out of sequence. The log is preserved and publishing must pause.
    Corrupt,
}

public sealed record CommitLogContents(IReadOnlyList<CommitRecord> Records, CommitLogState State, long ValidLength);

public sealed record CommitDiagnostics(double LockWaitMs, double LockHeldMs, int Retries);

public sealed record AppendResult(CommitRecord Record, bool Replayed, CommitDiagnostics Diagnostics);

public sealed class CommitLockBusyException() : Exception("Another computer is publishing to this project. Try again shortly.");

public sealed class CommitConflictException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

// Binary record format: "STLC", int32 payload length, JSON payload, first 8 bytes of SHA-256(payload).
public static class CommitFormat
{
    private static readonly byte[] Magic = "STLC"u8.ToArray();
    private const int HeaderLength = 8;
    private const int ChecksumLength = 8;
    private const int MaxPayload = 1 << 20;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static byte[] Encode(CommitRecord record)
    {
        var payload = JsonSerializer.SerializeToUtf8Bytes(record, Json);
        var bytes = new byte[HeaderLength + payload.Length + ChecksumLength];
        Magic.CopyTo(bytes, 0);
        BinaryPrimitives.WriteInt32LittleEndian(bytes.AsSpan(4), payload.Length);
        payload.CopyTo(bytes, HeaderLength);
        SHA256.HashData(payload).AsSpan(0, ChecksumLength).CopyTo(bytes.AsSpan(HeaderLength + payload.Length));
        return bytes;
    }

    public static CommitLogContents Decode(byte[] data)
    {
        var records = new List<CommitRecord>();
        var offset = 0;
        while (offset < data.Length)
        {
            var remaining = data.Length - offset;
            if (remaining < HeaderLength)
            {
                return new CommitLogContents(records, CommitLogState.TornTail, offset);
            }
            if (!data.AsSpan(offset, 4).SequenceEqual(Magic))
            {
                return new CommitLogContents(records, CommitLogState.Corrupt, offset);
            }
            var length = BinaryPrimitives.ReadInt32LittleEndian(data.AsSpan(offset + 4));
            if (length is <= 0 or > MaxPayload)
            {
                return new CommitLogContents(records, CommitLogState.Corrupt, offset);
            }
            var total = HeaderLength + length + ChecksumLength;
            if (remaining < total)
            {
                return new CommitLogContents(records, CommitLogState.TornTail, offset);
            }

            var payload = data.AsSpan(offset + HeaderLength, length);
            var valid = SHA256.HashData(payload).AsSpan(0, ChecksumLength).SequenceEqual(data.AsSpan(offset + HeaderLength + length, ChecksumLength));
            CommitRecord? record = null;
            if (valid)
            {
                try
                {
                    record = JsonSerializer.Deserialize<CommitRecord>(payload, Json);
                }
                catch (JsonException)
                {
                    valid = false;
                }
            }
            var expectedSeq = records.Count + 1;
            if (!valid || record is null || record.Seq != expectedSeq)
            {
                // A bad final record is an interrupted write; a bad record with data after it is real damage.
                return new CommitLogContents(records, offset + total == data.Length && !(valid && record is not null) ? CommitLogState.TornTail : CommitLogState.Corrupt, offset);
            }
            records.Add(record);
            offset += total;
        }
        return new CommitLogContents(records, CommitLogState.Ok, offset);
    }
}
