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
    // The file is shorter than the position a reader holds: it was replaced (for example restored from a backup).
    Diverged,
}

// Where a reader stands in a log: the byte offset after the last receipt it applied, and that receipt's sequence number.
public readonly record struct LogPosition(long Offset, long Seq);

// The receipts decoded from one stretch of the log, with the exact byte offset where each starts and where the stretch ends,
// so a reader that applies them knows its position without re-measuring anything.
public sealed class CommitTail(List<CommitRecord> records, List<long> starts, long end) : IReadOnlyList<CommitRecord>
{
    public IReadOnlyList<long> Starts => starts;
    public long End => end;
    public int Count => records.Count;
    public CommitRecord this[int index] => records[index];
    public IEnumerator<CommitRecord> GetEnumerator() => records.GetEnumerator();
    System.Collections.IEnumerator System.Collections.IEnumerable.GetEnumerator() => GetEnumerator();
}

public sealed record CommitLogContents(IReadOnlyList<CommitRecord> Records, CommitLogState State, long ValidLength);

// BytesRead is what the writer read while holding the log: a position-based append reads only the new tail.
public sealed record CommitDiagnostics(double LockWaitMs, double LockHeldMs, int Retries, long BytesRead = 0);

public sealed record AppendResult(CommitRecord Record, bool Replayed, CommitDiagnostics Diagnostics);

public sealed class CommitLockBusyException() : Exception("Another computer is publishing to this project. Try again shortly.");

public sealed class CommitConflictException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

// Binary record format: four-byte magic, int32 payload length, JSON payload, first 8 bytes of SHA-256(payload).
public static class CommitFormat
{
    private static readonly byte[] Magic = "STLC"u8.ToArray();
    // Legacy readers stop at these receipts instead of silently ignoring recycle transitions.
    private static readonly byte[] RecycleMagic = "STL2"u8.ToArray();
    private const int HeaderLength = 8;
    private const int ChecksumLength = 8;
    private const int MaxPayload = 1 << 20;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static byte[] Encode(CommitRecord record)
    {
        var payload = JsonSerializer.SerializeToUtf8Bytes(record, Json);
        var bytes = new byte[HeaderLength + payload.Length + ChecksumLength];
        var magic = record.Action is "project.recycle" or "project.restore" or "experiment.recycle" or "experiment.restore"
            ? RecycleMagic : Magic;
        magic.CopyTo(bytes, 0);
        BinaryPrimitives.WriteInt32LittleEndian(bytes.AsSpan(4), payload.Length);
        payload.CopyTo(bytes, HeaderLength);
        SHA256.HashData(payload).AsSpan(0, ChecksumLength).CopyTo(bytes.AsSpan(HeaderLength + payload.Length));
        return bytes;
    }

    public static int EncodedLength(CommitRecord record) => Encode(record).Length;

    public static CommitLogContents Decode(byte[] data) => DecodeFrom(data, 0, 1);

    // Decodes records from data, which starts at byte aseOffset of the log with the receipt numbered irstSeq.
    // Offsets in the result are absolute positions in the log.
    public static CommitLogContents DecodeFrom(byte[] data, long baseOffset, long firstSeq)
    {
        var records = new List<CommitRecord>();
        var starts = new List<long>();
        var offset = 0;
        while (offset < data.Length)
        {
            var remaining = data.Length - offset;
            if (remaining < HeaderLength)
            {
                return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), CommitLogState.TornTail, baseOffset + offset);
            }
            var magic = data.AsSpan(offset, 4);
            if (!magic.SequenceEqual(Magic) && !magic.SequenceEqual(RecycleMagic))
            {
                return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), CommitLogState.Corrupt, baseOffset + offset);
            }
            var length = BinaryPrimitives.ReadInt32LittleEndian(data.AsSpan(offset + 4));
            if (length is <= 0 or > MaxPayload)
            {
                return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), CommitLogState.Corrupt, baseOffset + offset);
            }
            var total = HeaderLength + length + ChecksumLength;
            if (remaining < total)
            {
                return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), CommitLogState.TornTail, baseOffset + offset);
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
            var expectedSeq = firstSeq + records.Count;
            if (!valid || record is null || record.Seq != expectedSeq)
            {
                // A bad final record is an interrupted write; a bad record with data after it is real damage.
                return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), offset + total == data.Length && !(valid && record is not null) ? CommitLogState.TornTail : CommitLogState.Corrupt, baseOffset + offset);
            }
            records.Add(record);
            starts.Add(baseOffset + offset);
            offset += total;
        }
        return new CommitLogContents(new CommitTail(records, starts, baseOffset + offset), CommitLogState.Ok, baseOffset + offset);
    }
}
