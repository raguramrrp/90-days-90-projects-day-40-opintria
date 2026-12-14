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


def export_buyer_brief_pdf(
    product_name: str,
    brand: str,
    category: str,
    summary_rows: List[List[str]],
    offers: List[Dict[str, Any]],
    pros: List[Dict[str, Any]],
    cons: List[Dict[str, Any]],
    delivery_cons: List[Dict[str, Any]],
    trust_notice: str | None = None,
) -> bytes:
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=letter, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"OPINTRIA Buyer Brief — {product_name}", styles["Title"]),
        Paragraph(f"{brand} · {category}", styles["Normal"]),
        Spacer(1, 10),
    ]

    if trust_notice:
        elements.append(Paragraph(f"<b>Buyer Note:</b> {trust_notice}", styles["Normal"]))
        elements.append(Spacer(1, 8))

    t_sum = Table([["Overview", "Value"]] + summary_rows, colWidths=[180, 340])
    t_sum.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2457D6")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("PADDING", (0, 0), (-1, -1), 5),
        ])
    )
    elements.append(t_sum)
    elements.append(Spacer(1, 12))

    if offers:
        elements.append(Paragraph("Verified Store Offers", styles["Heading2"]))
        offer_data = [["Marketplace", "Seller", "Effective Price", "Availability"]]
        for o in offers[:8]:
            offer_data.append([
                str(o.get("marketplace", "")),
                str(o.get("seller", ""))[:26],
                f"{o.get('currency', 'INR')} {o.get('effective_price', '')}",
                str(o.get("availability", "")).replace("_", " "),
            ])
        t_offers = Table(offer_data, colWidths=[130, 160, 120, 110])
        t_offers.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#20252D")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 4),
            ])
        )
        elements.append(t_offers)
        elements.append(Spacer(1, 12))

    if pros:
        elements.append(Paragraph("What Verified Buyers Praise", styles["Heading2"]))
        for p in pros:
            elements.append(Paragraph(f"• <b>{p['aspect']}</b> ({p['count']} mentions): \"{p['example_quote']}\"", styles["Normal"]))
        elements.append(Spacer(1, 8))

    if cons:
        elements.append(Paragraph("Common Product Complaints", styles["Heading2"]))
        for c in cons:
            elements.append(Paragraph(f"• <b>{c['aspect']}</b> ({c['count']} mentions): \"{c['example_quote']}\"", styles["Normal"]))
        elements.append(Spacer(1, 8))

    if delivery_cons:
        elements.append(Paragraph("Seller & Delivery Feedback (Separate from Product Quality)", styles["Heading2"]))
        for d in delivery_cons:
            elements.append(Paragraph(f"• <b>{d['aspect']}</b> ({d['count']} mentions): \"{d['example_quote']}\"", styles["Normal"]))

    doc.build(elements)
    return out.getvalue()
