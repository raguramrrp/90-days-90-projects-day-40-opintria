import csv
import io
from typing import Any, Dict, List

import openpyxl
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def export_records_csv(rows: List[Dict[str, Any]], fieldnames: List[str]) -> bytes:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    for r in rows:
        writer.writerow({k: r.get(k, "") for k in fieldnames})
    return buf.getvalue().encode("utf-8-sig")


def export_records_xlsx(
    title: str,
    summary_metrics: Dict[str, Any],
    rows: List[Dict[str, Any]],
    fieldnames: List[str],
) -> bytes:
    wb = openpyxl.Workbook()
    ws_summary = wb.active
    ws_summary.title = "Summary"
    ws_summary.append(["OPINTRIA Report", title])
    ws_summary.append([])
    ws_summary.append(["Metric", "Value"])
    for k, v in summary_metrics.items():
        ws_summary.append([str(k), str(v)])

    ws_data = wb.create_sheet(title="Records")
    ws_data.append(fieldnames)
    for r in rows:
        ws_data.append([str(r.get(k, "")) for k in fieldnames])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_records_pdf(
    title: str,
    summary_metrics: Dict[str, Any],
    rows: List[Dict[str, Any]],
    fieldnames: List[str],
) -> bytes:
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=letter, leftMargin=32, rightMargin=32, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"OPINTRIA — {title}", styles["Title"]),
        Spacer(1, 10),
        Paragraph("Calculated Summary Metrics", styles["Heading2"]),
    ]

    summary_table_data = [["Metric", "Value"]] + [[str(k), str(v)] for k, v in summary_metrics.items()]
    t_sum = Table(summary_table_data, colWidths=[240, 280])
    t_sum.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B1E3D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("PADDING", (0, 0), (-1, -1), 5),
        ])
    )
    elements.append(t_sum)
    elements.append(Spacer(1, 14))
    elements.append(Paragraph(f"Records ({len(rows)} rows)", styles["Heading2"]))

    if rows:
        display_cols = fieldnames[:6]
        table_data = [display_cols]
        for r in rows[:60]:
            table_data.append([str(r.get(c, ""))[:42] for c in display_cols])
        t_rows = Table(table_data)
        t_rows.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A5F")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("PADDING", (0, 0), (-1, -1), 4),
            ])
        )
        elements.append(t_rows)
    else:
        elements.append(Paragraph("No matching records found for the selected criteria.", styles["Normal"]))

    doc.build(elements)
    return out.getvalue()
