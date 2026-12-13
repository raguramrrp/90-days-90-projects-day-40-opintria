from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import (
    Investigation,
    InvestigationAudit,
    InvestigationEvidence,
    User,
)
from app.schemas.common import (
    InvestigationCreate,
    InvestigationEvidenceCreate,
    InvestigationUpdate,
)
from app.services.exports import export_records_pdf

router = APIRouter(prefix="/api/investigations", tags=["Investigations"])

VALID_STATUSES = {"Open", "Under Review", "Escalated", "Resolved", "Closed"}


@router.get("")
def list_investigations(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Investigation)
    if status:
        q = q.filter(Investigation.status == status)
    items = q.order_by(Investigation.updated_at.desc()).all()
    return {
        "total": len(items),
        "items": [
            {
                "id": inv.id,
                "title": inv.title,
                "description": inv.description,
                "status": inv.status,
                "evidence_count": len(inv.evidence_items),
                "created_at": inv.created_at.isoformat(),
                "updated_at": inv.updated_at.isoformat(),
            }
            for inv in items
        ],
    }


@router.post("", status_code=201)
def create_investigation(payload: InvestigationCreate, db: Session = Depends(get_db)):
    user = db.query(User).first()
    inv = Investigation(
        title=payload.title.strip(),
        description=payload.description,
        status="Open",
        assigned_user_id=user.id if user else None,
    )
    db.add(inv)
    db.flush()

    if payload.evidence_type and payload.reference_id is not None:
        db.add(
            InvestigationEvidence(
                investigation_id=inv.id,
                evidence_type=payload.evidence_type,
                reference_id=payload.reference_id,
                notes=payload.notes,
                source_reference=f"{payload.evidence_type}:{payload.reference_id}",
            )
        )

    db.add(
        InvestigationAudit(
            investigation_id=inv.id,
            user_id=user.id if user else None,
            action="created",
            previous_value=None,
            new_value="Open",
        )
    )
    db.commit()
    db.refresh(inv)
    return {"id": inv.id, "title": inv.title, "status": inv.status}


@router.get("/{investigation_id}")
def get_investigation(investigation_id: int, db: Session = Depends(get_db)):
    inv = db.query(Investigation).filter(Investigation.id == investigation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    return {
        "id": inv.id,
        "title": inv.title,
        "description": inv.description,
        "status": inv.status,
        "created_at": inv.created_at.isoformat(),
        "updated_at": inv.updated_at.isoformat(),
        "evidence": [
            {
                "id": ev.id,
                "evidence_type": ev.evidence_type,
                "reference_id": ev.reference_id,
                "notes": ev.notes,
                "source_reference": ev.source_reference,
                "created_at": ev.created_at.isoformat(),
            }
            for ev in inv.evidence_items
        ],
        "audit_history": [
            {
                "id": au.id,
                "action": au.action,
                "previous_value": au.previous_value,
                "new_value": au.new_value,
                "created_at": au.created_at.isoformat(),
            }
            for au in sorted(inv.audit_logs, key=lambda x: x.created_at, reverse=True)
        ],
    }


@router.patch("/{investigation_id}")
def update_investigation(
    investigation_id: int, payload: InvestigationUpdate, db: Session = Depends(get_db)
):
    inv = db.query(Investigation).filter(Investigation.id == investigation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")

    user = db.query(User).first()
    if payload.status:
        if payload.status not in VALID_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {sorted(VALID_STATUSES)}")
        prev = inv.status
        inv.status = payload.status
        db.add(
            InvestigationAudit(
                investigation_id=inv.id,
                user_id=user.id if user else None,
                action="status_changed",
                previous_value=prev,
                new_value=payload.status,
            )
        )
    if payload.description is not None:
        inv.description = payload.description
        db.add(
            InvestigationAudit(
                investigation_id=inv.id,
                user_id=user.id if user else None,
                action="notes_updated",
                previous_value=None,
                new_value=payload.description[:120],
            )
        )
    db.commit()
    db.refresh(inv)
    return {"id": inv.id, "status": inv.status, "description": inv.description}


@router.post("/{investigation_id}/evidence", status_code=201)
def add_evidence(
    investigation_id: int,
    payload: InvestigationEvidenceCreate,
    db: Session = Depends(get_db),
):
    inv = db.query(Investigation).filter(Investigation.id == investigation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")

    user = db.query(User).first()
    ev = InvestigationEvidence(
        investigation_id=inv.id,
        evidence_type=payload.evidence_type,
        reference_id=payload.reference_id,
        notes=payload.notes,
        source_reference=payload.source_reference or f"{payload.evidence_type}:{payload.reference_id}",
    )
    db.add(ev)
    db.add(
        InvestigationAudit(
            investigation_id=inv.id,
            user_id=user.id if user else None,
            action="evidence_added",
            previous_value=None,
            new_value=f"{payload.evidence_type} #{payload.reference_id}",
        )
    )
    db.commit()
    return {"id": ev.id, "investigation_id": inv.id}


@router.get("/{investigation_id}/export")
def export_investigation_pdf(investigation_id: int, db: Session = Depends(get_db)):
    inv = db.query(Investigation).filter(Investigation.id == investigation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    rows = [
        {
            "evidence_type": ev.evidence_type,
            "reference_id": ev.reference_id,
            "notes": ev.notes or "",
            "source_reference": ev.source_reference or "",
            "created_at": ev.created_at.isoformat(),
        }
        for ev in inv.evidence_items
    ]
    pdf_bytes = export_records_pdf(
        title=f"Investigation #{inv.id}: {inv.title}",
        summary_metrics={
            "Status": inv.status,
            "Evidence Items": len(rows),
            "Created At": inv.created_at.isoformat(),
        },
        rows=rows,
        fieldnames=["evidence_type", "reference_id", "notes", "source_reference", "created_at"],
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="investigation_{inv.id}.pdf"'},
    )
