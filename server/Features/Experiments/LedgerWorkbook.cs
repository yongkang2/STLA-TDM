using System.IO.Compression;
using System.Xml;
using System.Text;

namespace StlaTdm.Api.Features.Experiments;

internal static class LedgerWorkbook
{
    public const int MaxRows = 1_048_575;
    private const string SheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

    private static readonly string[] DefaultColumns = ["name", "date", "vehicle", "model", "executor", "validity", "files"];
    private sealed record Column(string English, string Chinese, Func<ExperimentView, bool, string> Value);
    private static readonly Dictionary<string, Column> Columns = new(StringComparer.Ordinal)
    {
        ["name"] = new("Test name", "试验名称", (row, _) => row.Name),
        ["date"] = new("Date", "日期", (row, _) => row.TestDate),
        ["vehicle"] = new("VIN", "VIN", (row, _) => row.Vin),
        ["model"] = new("Vehicle model", "车型", (row, _) => row.VehicleModel),
        ["executor"] = new("Executor", "执行人", (row, _) => row.ExecutorName),
        ["validity"] = new("Validity", "有效性", (row, chinese) => chinese
            ? row.Validity switch { "valid" => "有效", "invalid" => "无效", _ => "待判定" } : row.Validity),
        ["files"] = new("Attachments", "附件数", (row, _) => row.AttachmentCount.ToString(System.Globalization.CultureInfo.InvariantCulture)),
        ["battery"] = new("High-voltage battery configuration", "高压电池配置", (row, _) => row.BatteryConfig ?? ""),
        ["comment"] = new("Comment", "备注", (row, _) => row.Comment ?? ""),
    };

    public static bool ValidColumns(string[] keys) =>
        keys.Length > 0 && keys.Length <= Columns.Count && keys.Distinct().Count() == keys.Length && keys.All(Columns.ContainsKey);

    public static byte[] Create(IEnumerable<ExperimentView> rows, bool chinese, string[]? keys = null)
    {
        var columns = (keys ?? DefaultColumns).Select(key => Columns[key]).ToArray();
        using var output = new MemoryStream();
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            WritePart(zip, "[Content_Types].xml", """
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
                  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
                </Types>
                """);
            WritePart(zip, "_rels/.rels", """
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
                </Relationships>
                """);
            WritePart(zip, "xl/workbook.xml", """
                <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                  <sheets><sheet name="Ledger" sheetId="1" r:id="rId1"/></sheets>
                </workbook>
                """);
            WritePart(zip, "xl/_rels/workbook.xml.rels", """
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
                </Relationships>
                """);
            using var sheet = zip.CreateEntry("xl/worksheets/sheet1.xml").Open();
            using var xml = XmlWriter.Create(sheet);
            xml.WriteStartElement("worksheet", SheetNamespace);
            xml.WriteStartElement("sheetData", SheetNamespace);
            WriteRow(xml, columns.Select(column => chinese ? column.Chinese : column.English).ToArray());
            foreach (var row in rows)
            {
                WriteRow(xml, columns.Select(column => column.Value(row, chinese)).ToArray());
            }
            xml.WriteEndElement();
            xml.WriteEndElement();
        }
        return output.ToArray();
    }

    private static void WritePart(ZipArchive zip, string path, string contents)
    {
        using var writer = new StreamWriter(zip.CreateEntry(path).Open());
        writer.Write(contents);
    }

    private static void WriteRow(XmlWriter xml, string[] cells)
    {
        xml.WriteStartElement("row", SheetNamespace);
        foreach (var cell in cells)
        {
            xml.WriteStartElement("c", SheetNamespace);
            xml.WriteAttributeString("t", "inlineStr");
            xml.WriteStartElement("is", SheetNamespace);
            xml.WriteStartElement("t", SheetNamespace);
            xml.WriteAttributeString("xml", "space", null, "preserve");
            // Inline strings preserve leading zeroes and keep formula-like source text inert.
            xml.WriteString(string.Concat(cell.EnumerateRunes()
                .Where(c => c.Value is 9 or 10 or 13 or >= 32 and <= 0xD7FF or >= 0xE000 and <= 0xFFFD or >= 0x10000)
                .Select(c => c.ToString())));
            xml.WriteEndElement();
            xml.WriteEndElement();
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
    }
}
