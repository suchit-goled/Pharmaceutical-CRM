import urllib.request
import json

res = json.loads(urllib.request.urlopen("http://127.0.0.1:8000/api/hcps?page=1&page_size=20").read())
print(f"Total HCPs: {res['total']}")
for h in res["items"]:
    print(f"  {h['id']}: Dr. {h['first_name']} {h['last_name']} ({h['specialty']}) - NPI: {h['npi_number']}")
