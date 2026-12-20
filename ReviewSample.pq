// Create parameters named SampleCsvPath (text) and ToleranceCents (whole number).
let
    Source = Csv.Document(File.Contents(SampleCsvPath), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {{"line_id", Int64.Type}, {"service", type text}, {"account", Int64.Type}, {"day", Int64.Type}, {"list_cents", Int64.Type}, {"waiver_cents", Int64.Type}, {"posted_cents", Int64.Type}}, "en-US"),
    Expected = Table.AddColumn(Types, "expected_cents", each [list_cents]-[waiver_cents], Int64.Type),
    Variance = Table.AddColumn(Expected, "variance_cents", each [posted_cents]-[expected_cents], Int64.Type),
    Review = Table.AddColumn(Variance, "review", each Number.Abs([variance_cents])>ToleranceCents, type logical)
in
    Review
