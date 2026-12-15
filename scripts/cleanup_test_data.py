import sys
from pathlib import Path
backend_dir = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(backend_dir))

from database import SessionLocal
import models

db = SessionLocal()
try:
    hcp_ids = [h.id for h in db.query(models.HCP).filter(models.HCP.last_name == "Jenkins").all()]
    if hcp_ids:
        del_leads = db.query(models.Lead).filter(models.Lead.converted_hcp_id.in_(hcp_ids)).delete(synchronize_session=False)
        del_hcps = db.query(models.HCP).filter(models.HCP.id.in_(hcp_ids)).delete(synchronize_session=False)
        db.commit()
        print(f"Successfully cleaned up {del_leads} test leads and {del_hcps} test HCPs.")
    else:
        print("No test duplicate records found.")
finally:
    db.close()
