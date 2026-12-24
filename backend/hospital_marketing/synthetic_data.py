"""
Fictional, synthetic data used by mock adapters and the demo seed.
No real people, phone numbers or accounts. Phone numbers use the +91 90000 xxxxx block
and email addresses use the reserved example.com domain.
"""

FIRST_NAMES = [
    "Aarav", "Ananya", "Vihaan", "Diya", "Arjun", "Ishita", "Reyansh", "Meera", "Kabir", "Saanvi",
    "Rohan", "Kavya", "Aditya", "Nisha", "Siddharth", "Pooja", "Karthik", "Lakshmi", "Varun", "Sneha",
    "Pranav", "Divya", "Harsha", "Shruti", "Manoj", "Anjali", "Rahul", "Deepa", "Nikhil", "Swathi",
    "Suresh", "Bhavana", "Ganesh", "Rekha", "Vikram", "Asha", "Naveen", "Priya", "Tejas", "Gayatri",
]

LAST_NAMES = [
    "Rao", "Sharma", "Iyer", "Reddy", "Nair", "Menon", "Gowda", "Shetty", "Kulkarni", "Hegde",
    "Pillai", "Kamath", "Bhat", "Naidu", "Patil", "Joshi", "Krishnan", "Murthy", "Prasad", "Das",
    "Varma", "Acharya", "Pai", "Shenoy", "Chandra", "Mishra", "Agarwal", "Kumar", "Srinivasan", "Ramesh",
]

LOCALITIES = [
    "Bellandur", "HSR Layout", "Koramangala", "Sarjapur Road", "Marathahalli", "Whitefield",
    "Electronic City", "BTM Layout", "Indiranagar", "JP Nagar", "Hebbal", "Jayanagar",
]

DEPARTMENTS = [
    "General Medicine", "Cardiology", "Orthopaedics", "Dental Care", "Obstetrics & Gynaecology",
    "Paediatrics", "Dermatology", "ENT", "Preventive Health Checkup",
]

# (category, inbound enquiry, staff reply) — administrative enquiries only, no medical advice.
WHATSAPP_THREADS = [
    ("appointment", "Hi, I would like to book a cardiology consultation for my father this week. What is the process?",
     "Thank you for contacting Aarogya Multispeciality Hospital. Please share your father's name and a preferred date and time. Our front desk will confirm the available slot with the Cardiology department."),
    ("location", "Where exactly is the hospital located? Is there parking available?",
     "We are at No. 18, Outer Ring Road, Bellandur, Bengaluru 560103, near Bellandur Lake Junction. On-site parking and wheelchair access are available."),
    ("health_checkup", "Do you have full body health checkup packages?",
     "Yes, we offer preventive health checkup packages. Our front desk will share the package contents and pricing with you. Would you like a call back?"),
    ("consultation", "Is an orthopaedic consultation available on Saturday?",
     "Our OPD is open Monday to Saturday, 8:00 AM to 8:00 PM. Please share your preferred time and our front desk will confirm availability in the Orthopaedics department."),
    ("department", "Do you have a dermatology department?",
     "Yes, Dermatology is one of our OPD departments. Please share a preferred date and time and our team will confirm the slot."),
    ("facility", "Is there a pharmacy and lab inside the hospital?",
     "Yes, we have a 24x7 in-house pharmacy and a diagnostic laboratory, along with radiology services (X-ray, ultrasound and CT)."),
    ("follow_up", "I visited last week for a dental check. Can I schedule my follow-up visit?",
     "Certainly. Please share your preferred date and time and the name used during your last visit. Our front desk will schedule your follow-up with Dental Care."),
    ("administrative", "Do you accept health insurance for cashless treatment?",
     "Our insurance desk assists with cashless claims. Please share your insurer name and our team will confirm the applicable process."),
    ("appointment", "Can I get an appointment with a gynaecologist tomorrow morning?",
     "Thank you for reaching out. Please share the patient's name and a preferred time. Our front desk will confirm availability in Obstetrics & Gynaecology."),
    ("consultation", "What are the OPD timings on Sunday?",
     "On Sundays our OPD is open from 9:00 AM to 1:00 PM. Emergency services are available 24x7."),
]

FOLLOW_UP_INBOUND = [
    "Thank you. Tomorrow 11 AM works for me.",
    "Okay, please call me back in the evening.",
    "Noted, thanks for the quick reply.",
    "Can you also share the location pin?",
    "Please confirm the slot once booked.",
]

URGENT_THREAD = (
    "urgent",
    "My mother has severe chest pain and difficulty breathing since 30 minutes. What should I do?",
    "This may need urgent medical attention. Please call 108 / 112 for an ambulance immediately or bring her to our 24x7 Emergency department right away. A member of our team is being alerted to assist you.",
)

WEBSITE_MESSAGES = [
    "Requesting an appointment slot for a consultation.",
    "Please call back regarding OPD timings.",
    "Requesting information on preventive health checkup packages.",
    "Would like to know the appointment booking process.",
    "Please share visiting hours and parking details.",
]
