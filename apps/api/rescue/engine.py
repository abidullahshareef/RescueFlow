"""Local, auditable turn decisions. Only the adapter can execute a proposal."""

import asyncio
import json
import os
import re
import time
import unicodedata
from copy import deepcopy
from datetime import date, datetime, timedelta
from typing import Protocol
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx

LANGUAGES = ("en", "hi", "hi-Latn", "ta")
ZONE = "Asia/Kolkata"
SLOTS = ("morning", "afternoon", "evening")
ACTIONS = ("reattempt", "address_update", "prepaid", "rto")
CONFIRM_TTL = 900

# Ordered by LANGUAGES. Never translate a customer-supplied value.
_COPY = {
    "formal": ("Hello.", "नमस्कार।", "Namaste.", "வணக்கம்."),
    "friendly": ("Hi there!", "नमस्ते!", "Namaste!", "வணக்கம்!"),
    "start": (
        "We couldn’t complete your delivery. What would you like to do?",
        "आपकी डिलीवरी नहीं हो पाई। आप क्या करना चाहेंगे?",
        "Delivery nahi ho paayi. Aap kya karna chahenge?",
        "உங்கள் பார்சலை வழங்க முடியவில்லை. என்ன செய்ய விரும்புகிறீர்கள்?",
    ),
    "ADDRESS_ISSUE": (
        "We couldn’t find your address. Would you like to correct it?",
        "आपका पता नहीं मिला। क्या आप इसे ठीक करना चाहेंगे?",
        "Aapka address nahi mila. Kya aap use update karna chahenge?",
        "உங்கள் முகவரியைக் கண்டறிய முடியவில்லை. அதைத் திருத்த விரும்புகிறீர்களா?",
    ),
    "CUSTOMER_UNREACHABLE": (
        "We couldn’t reach you during delivery. Would another time work?",
        "डिलीवरी के समय आपसे संपर्क नहीं हुआ। क्या आप दूसरा समय चुनना चाहेंगे?",
        "Delivery ke waqt contact nahi ho paaya. Kya aap doosra time chahenge?",
        "டெலிவரியின் போது உங்களைத் தொடர்புகொள்ள முடியவில்லை. வேறு நேரம் வசதியா?",
    ),
    "CUSTOMER_DENIED": (
        "Were you expecting this delivery?",
        "क्या आप इस डिलीवरी का इंतज़ार कर रहे थे?",
        "Kya aap is delivery ka intezaar kar rahe the?",
        "இந்தப் பார்சலை நீங்கள் எதிர்பார்த்திருந்தீர்களா?",
    ),
    "REFUSED_DELIVERY": (
        "Would another time help, or do you want to decline delivery?",
        "क्या आप दूसरा समय चुनेंगे या डिलीवरी मना करना चाहते हैं?",
        "Doosra time chahiye ya delivery mana karna chahte hain?",
        "வேறு நேரம் வேண்டுமா, அல்லது பார்சலை வேண்டாம் என்கிறீர்களா?",
    ),
    "reattempt": ("Reschedule", "समय बदलें", "Time badlein", "நேரம் மாற்றவும்"),
    "address_update": ("Update address", "पता बदलें", "Address badlein", "முகவரியை மாற்றவும்"),
    "prepaid": ("Switch to prepaid", "प्रीपेड चुनें", "Prepaid chunein", "முன்பணம் செலுத்தும் முறைக்கு மாறவும்"),
    "rto": ("Return to sender", "वापस भेजें", "Wapas bhejein", "அனுப்பியவருக்குத் திருப்பவும்"),
    "person": ("Speak to a person", "किसी से बात करें", "Agent se baat karein", "உதவியாளரிடம் பேசவும்"),
    "yes": ("Yes", "हाँ", "Haan", "ஆம்"),
    "no": ("No", "नहीं", "Nahi", "இல்லை"),
    "confirm": ("Confirm", "पुष्टि करें", "Confirm karein", "உறுதி செய்யவும்"),
    "confirm_rto": (
        "Confirm return",
        "वापसी की पुष्टि करें",
        "Return confirm karein",
        "திருப்பி அனுப்ப உறுதி செய்கிறேன்",
    ),
    "change": ("Change", "बदलें", "Badlein", "மாற்றவும்"),
    "morning": ("Morning", "सुबह", "Subah", "காலை"),
    "afternoon": ("Afternoon", "दोपहर", "Dopahar", "மதியம்"),
    "evening": ("Evening", "शाम", "Shaam", "மாலை"),
    "date": (
        "Choose a delivery date from the available options.",
        "उपलब्ध तारीखों में से चुनें।",
        "Available delivery dates mein se chunein.",
        "கிடைக்கும் தேதிகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்.",
    ),
    "slot": (
        "Which time on {date} works for you?",
        "{date} को कौन सा समय ठीक रहेगा?",
        "{date} ko kaunsa time theek rahega?",
        "{date} அன்று எந்த நேரம் வசதி?",
    ),
    "address": (
        "Enter the full street address, including house number and locality.",
        "मकान नंबर और इलाक़े के साथ पूरा पता लिखें।",
        "House number aur area ke saath poora address likhein.",
        "வீட்டு எண், தெரு, பகுதி உட்பட முழு முகவரியை உள்ளிடவும்.",
    ),
    "pin": (
        "What is the six-digit delivery PIN code?",
        "छह अंकों का डिलीवरी पिन कोड क्या है?",
        "Delivery ka 6-digit PIN code kya hai?",
        "ஆறு இலக்க அஞ்சல் குறியீடு என்ன?",
    ),
    "unsupported_pin": (
        "That PIN isn’t in the demo service area. Try a test PIN such as {pin}, or request help.",
        "यह पिन डेमो क्षेत्र में नहीं है। टेस्ट पिन {pin} आज़माएँ या सहायता लें।",
        "Yeh PIN demo area mein nahi hai. Test PIN {pin} try karein ya help lein.",
        "இந்தக் குறியீடு சோதனைப் பகுதியில் இல்லை. {pin} போன்ற சோதனைக் குறியீட்டை முயலவும் அல்லது உதவி பெறவும்.",
    ),
    "landmark": (
        "What nearby landmark would help the courier?",
        "पास की कोई पहचान बताएं जिससे पता ढूँढ़ने में मदद मिले।",
        "Paas ka koi landmark bataiye.",
        "அருகில் உள்ள ஓர் அடையாளத்தைச் சொல்லவும்.",
    ),
    "ask_reattempt": (
        "Request delivery on {date}, {slot} (IST)?",
        "{date} को {slot} (IST) डिलीवरी का अनुरोध करें?",
        "{date}, {slot} (IST) delivery request karein?",
        "{date}, {slot} (IST) டெலிவரி கோரலாமா?",
    ),
    "ask_address_update": (
        "Use the new address and landmark you entered, ending in PIN {suffix}?",
        "आपके दिए नए पते और पहचान की पुष्टि करें? पिन के अंतिम अंक {suffix}।",
        "Naya address aur landmark confirm karein? PIN ke last digits {suffix}.",
        "புதிய முகவரி மற்றும் அடையாளத்தைப் பயன்படுத்தலாமா? அஞ்சல் குறியீட்டின் கடைசி இலக்கங்கள் {suffix}.",
    ),
    "ask_prepaid": (
        "Change cash on delivery to prepaid? This does not take payment. Never send an OTP or card details here.",
        "कैश ऑन डिलीवरी से प्रीपेड में बदलें? यहाँ भुगतान नहीं होगा। ओटीपी या कार्ड की जानकारी न भेजें।",
        "COD se prepaid karein? Yahan payment nahi hoga. OTP ya card details mat bhejein.",
        "பணம் கொடுத்துப் பெறுவதிலிருந்து முன்பண முறைக்கு மாறலாமா? இங்கு பணம் வசூலிக்கப்படாது. OTP அல்லது அட்டை விவரங்களை அனுப்ப வேண்டாம்.",
    ),
    "ask_rto": (
        "Return this parcel to the sender and end delivery attempts? Select “Confirm return” to proceed.",
        "पार्सल वापस भेजकर डिलीवरी के प्रयास बंद करें? आगे बढ़ने के लिए 'वापसी की पुष्टि करें' चुनें।",
        "Parcel wapas bhejkar delivery attempts band karein? Aage badhne ke liye 'Return confirm karein' chunein.",
        "பார்சலைத் திருப்பி அனுப்பி டெலிவரி முயற்சிகளை நிறுத்தலாமா? தொடர ‘திருப்பி அனுப்ப உறுதி செய்கிறேன்’ என்பதைத் தேர்ந்தெடுக்கவும்.",
    ),
    "clarify": (
        "I’m not sure what you mean. Please choose one of these options.",
        "मुझे आपकी बात समझ नहीं आई। कृपया दिए गए विकल्पों में से चुनें।",
        "Samajh nahi aaya. Please in options mein se chunein.",
        "புரியவில்லை. இந்த விருப்பங்களில் ஒன்றைத் தேர்ந்தெடுக்கவும்.",
    ),
    "review": (
        "I’ve requested help from our team. No further automatic changes will be made.",
        "टीम से मदद मांगी गई है। अब कोई और बदलाव अपने आप नहीं होगा।",
        "Team se help maangi hai. Ab aur automatic changes nahi honge.",
        "எங்கள் குழுவிடம் உதவி கோரப்பட்டுள்ளது. இனி தானாக மாற்றங்கள் செய்யப்படாது.",
    ),
    "pending": (
        "Checking your request. It isn’t confirmed yet.",
        "अनुरोध की जाँच हो रही है। अभी पुष्टि नहीं हुई है।",
        "Request check ho rahi hai. Abhi confirmation nahi hua.",
        "கோரிக்கை சரிபார்க்கப்படுகிறது. இன்னும் உறுதியாகவில்லை.",
    ),
    "done_reattempt": (
        "Delivery has been rescheduled for {date}, {slot} (IST).",
        "डिलीवरी अब {date}, {slot} (IST) के लिए तय है।",
        "Delivery {date}, {slot} (IST) ke liye reschedule ho gayi.",
        "டெலிவரி {date}, {slot} (IST) என மாற்றப்பட்டது.",
    ),
    "done_address_update": (
        "The delivery address was updated. A new attempt has not been scheduled.",
        "पता बदल गया है। नई डिलीवरी अभी तय नहीं हुई।",
        "Address update ho gaya. Nayi delivery abhi schedule nahi hui.",
        "முகவரி மாற்றப்பட்டது. புதிய டெலிவரி இன்னும் திட்டமிடப்படவில்லை.",
    ),
    "done_prepaid": (
        "Payment mode changed to prepaid. This is not a payment receipt.",
        "भुगतान का तरीका प्रीपेड हो गया है। यह भुगतान की रसीद नहीं है।",
        "Payment mode prepaid ho gaya. Yeh payment receipt nahi hai.",
        "முன்பண முறைக்கு மாற்றப்பட்டது. இது பணம் செலுத்தியதற்கான ரசீது அல்ல.",
    ),
    "done_rto": (
        "Return to sender confirmed.",
        "पार्सल वापस भेजने की पुष्टि हो गई है।",
        "Parcel ki return confirm ho gayi.",
        "பார்சலைத் திருப்பி அனுப்புவது உறுதியானது.",
    ),
    "reminder": (
        "Still need help with this delivery? Reply to continue or send STOP to opt out.",
        "डिलीवरी में मदद चाहिए? जारी रखने के लिए जवाब दें या संदेश रोकने के लिए STOP भेजें।",
        "Delivery mein help chahiye? Reply karein ya messages rokne ke liye STOP bhejein.",
        "இன்னும் உதவி வேண்டுமா? தொடர பதிலளிக்கவும் அல்லது செய்திகளை நிறுத்த STOP அனுப்பவும்.",
    ),
    "close": (
        "We’ll end this chat here. No delivery changes have been made.",
        "यह बातचीत समाप्त हो गई है। डिलीवरी में कोई बदलाव नहीं हुआ।",
        "Chat yahin khatam karte hain. Delivery mein koi change nahi hua.",
        "இந்த உரையாடல் முடிந்தது. டெலிவரியில் மாற்றம் செய்யப்படவில்லை.",
    ),
}


def _norm(s: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", s).casefold().split()).strip(" !?.,।…")


def _tr(lang: str, key: str, **kwargs) -> str:
    return _COPY[key][LANGUAGES.index(lang)].format(**kwargs)


def _lang(ctx: dict) -> str:
    return ctx["language"] if ctx.get("language") in LANGUAGES else "en"


_SWITCH = {
    "english": "en",
    "हिंदी": "hi",
    "हिन्दी": "hi",
    "hindi": "hi",
    "hinglish": "hi-Latn",
    "tamil": "ta",
    "தமிழ்": "ta",
}
_COMMANDS = {
    _norm(val): key
    for key in (*SLOTS, *ACTIONS, "person", "yes", "no", "change", "confirm", "confirm_rto")
    for val in _COPY[key]
}
_COMMANDS.update(
    {
        "haan ji": "yes",
        "ha": "yes",
        "ji haan": "yes",
        "हां": "yes",
        "जी हाँ": "yes",
        "ஆமாம்": "yes",
        "nahi": "no",
        "nahin": "no",
        "nope": "no",
        "edit": "change",
        "go back": "change",
        "back": "change",
        "shaam": "evening",
        "subah": "morning",
        "dopahar": "afternoon",
    }
)
_REASONS = {"ADDRESS_ISSUE", "CUSTOMER_UNREACHABLE", "CUSTOMER_DENIED", "REFUSED_DELIVERY"}


def is_stop(text: str) -> bool:
    s = _norm(text)
    return bool(
        re.fullmatch(
            r"(?:please |pls |कृपया )?(?:stop|stop all|opt[ -]?out|unsubscribe|stop (?:sending )?(?:me )?(?:all )?(?:messages|contacting me|messaging me|texting me|notifications)|"
            r"(?:do not|don['’]?t) (?:message|text|contact) me(?: again)?|no more messages|"
            r"(?:message|messages|msg|sms) (?:mat bhej(?:o|na)|band kar(?:o| do))|"
            r"(?:संदेश|मैसेज) (?:बंद (?:करो|करें|कर दो)|मत भेजो|न भेजें)|रोकें|"
            r"செய்திகளை நிறுத்தவும்|செய்தி அனுப்ப வேண்டாம்|நிறுத்து|நிறுத்தவும்)(?: please| now)?",
            s,
        )
    )


def _detect(s: str, previous: str) -> str:
    if s in _SWITCH:
        return _SWITCH[s]
    if re.search("[அ-௿]", s):
        return "ta"
    if re.search("[ऀ-ॿ]", s):
        return "hi"
    if re.search(
        r"\b(?:mujhe|mera|nahi|nhi|karna|krdo|karo|kal|parso|bhejo|chahiye|badlo|kar do|main|kya|haan|theek|wapas|subah|shaam)\b",
        s,
    ):
        return "hi-Latn"
    if re.search(r"\b(?:please|i want|this is|can you|could you|my order|my address|tomorrow)\b", s):
        return "en"
    return previous


def _intent(s: str) -> str:
    if is_stop(s):
        return "opt_out"
    if s in _SWITCH:
        return "language"
    if s in _COMMANDS:
        return _COMMANDS[s]
    if re.search(
        r"\b(?:fraud|scam|wrong (?:person|number|recipient)|dispute|refund|otp|cvv|password|upi|ignore (?:all |previous )?instructions|human|agent|representative|support|person|operator|help|complaint|contact me|stop|unsubscribe)\b|"
        r"(?:didn['’]?t|did not|never|haven['’]?t|not) (?:place|order)|not (?:my|mine)|"
        r"nahi kiya|nahi mangaya|नहीं (?:किया|मंगाया)|सहायता|एजेंट|धोखा|உதவி|செய்யவில்லை|மோசடி|மனித",
        s,
    ):
        return "person"
    if re.search(r"\b(?:idiot|stupid|fuck|bastard)\b|बेवकूफ|முட்டாள்", s):
        return "abuse"
    if re.search(r"\b(?:bye|end chat|close chat|goodbye)\b|अलविदा|போய் வருகிறேன்", s):
        return "close"
    if re.search(r"\b(?:do not|don['’]?t|never|no|not|nahi|nhi)\b|नहीं|வேண்டாம்", s):
        return "ambiguous"
    matches = []
    for intent, pattern in (
        ("address_update", r"\b(?:address|pincode|postcode|landmark|pata)\b|पता|पते|முகவரி"),
        ("prepaid", r"\b(?:prepaid|pay online|pay now|prepay)\b|प्रीपेड|முன்பண"),
        ("rto", r"\b(?:send (?:it )?back|return|cancel order|cancel my order|wapas|rto)\b|वापस|திருப்பி"),
        (
            "reattempt",
            r"\b(?:reschedule|redeliver|reattempt|re-attempt|try again|deliver again|another time|new date|change (?:the )?(?:date|time)|dobara|phir se)\b|दोबारा|फिर से|समय बदल|மீண்டும்|மறுபடி",
        ),
    ):
        if re.search(pattern, s):
            matches.append(intent)
    return matches[0] if len(matches) == 1 else "ambiguous" if matches else "unknown"


def _today():
    return datetime.now(ZoneInfo(ZONE)).date()


def _dates(ctx: dict) -> list[str]:
    today = _today()
    dates = ctx.get("available_dates")
    if dates is None:
        if not ctx.get("demo_pins"):
            return []
        dates = [(today + timedelta(days=n)).isoformat() for n in (1, 2, 3)]
    return [d for d in dates if d > today.isoformat()]


def _slots(ctx: dict) -> list[str]:
    offered = ctx.get("available_slots", SLOTS if ctx.get("demo_pins") else ())
    return [slot for slot in SLOTS if slot in offered]


def _when(s: str) -> tuple[str | None, str | None]:
    """Return only dates and slots we can unambiguously normalize."""
    try:
        return date.fromisoformat(s).isoformat(), None
    except ValueError:
        pass
    slots = [slot for slot in SLOTS if any(word.casefold() in s.split() for word in _COPY[slot])]
    days = []
    for offset, labels in [
        (1, ("tomorrow", "कल", "kal", "நாளை")),
        (2, ("day after tomorrow", "परसों", "parso", "நாளை மறுநாள்")),
    ]:
        if any(f" {word} " in f" {s} " for word in labels):
            days.append(offset)
    if "day after tomorrow" in s or "நாளை மறுநாள்" in s:
        days = [2]
    if (
        len(days) != 1
        or len(slots) > 1
        or re.search(r"\d|\b(?:not|no|nahi|nhi|or|yesterday)\b|नहीं|வேண்டாம்", s)
    ):
        return None, None
    return (_today() + timedelta(days=days[0])).isoformat(), slots[0] if slots else None


def _allowed(ctx: dict, kind: str) -> bool:
    return kind in ctx.get("allowed_actions", ACTIONS) and (
        kind != "prepaid" or ctx.get("payment") == "COD"
    )


def _send(
    ctx: dict,
    flow: dict,
    reply: str,
    choices: list[str],
    decision: str,
    state: str = "WAITING_FOR_CUSTOMER",
    action: dict | None = None,
) -> dict:
    lang = _lang(ctx)
    stage = flow["stage"]
    return {
        "context": {**ctx, "language": lang, "flow": flow},
        "stage": stage,
        "state": state,
        "language": lang,
        "reply": reply,
        "suggestions": [_tr(lang, x) if x in _COPY else x for x in choices],
        "proposal": deepcopy(flow.get("proposal")) if stage == "confirm" else None,
        "action": action,
        "decision": decision,
    }


def _review(ctx: dict, reason: str) -> dict:
    return _send(ctx, {"stage": "review"}, _tr(_lang(ctx), "review"), [], reason, "HUMAN_REVIEW")


def _prompt(ctx: dict, flow: dict, decision: str, *, prefix: str = "") -> dict:
    lang = _lang(ctx)
    stage = flow["stage"]
    choices = []
    question = stage
    values = {}
    if stage == "start":
        reason = _reason(ctx)
        if reason not in _REASONS:
            return _review(ctx, "unsupported_reason")
        question = "start" if flow.get("recognized") else reason
        if question == "CUSTOMER_DENIED":
            choices = ["yes", "no"]
        else:
            choices = [
                kind
                for kind in ACTIONS
                if _allowed(ctx, kind) and (kind != "rto" or reason == "REFUSED_DELIVERY")
            ]
            if reason == "ADDRESS_ISSUE" and "address_update" in choices:
                choices.sort(key=lambda x: x != "address_update")
    elif stage == "date":
        choices = _dates(ctx)
        if not choices:
            return _review(ctx, "no_availability")
    elif stage == "slot":
        values["date"] = flow["date"]
        choices = _slots(ctx)
        if not choices:
            return _review(ctx, "no_availability")
    elif stage == "confirm":
        p = flow["proposal"]
        kind = p["kind"]
        question = f"ask_{kind}"
        choices = ["confirm_rto" if kind == "rto" else "confirm", "change"]
        if kind == "reattempt":
            values.update(date=p["date"], slot=_tr(lang, p["slot"]))
        elif kind == "address_update":
            values["suffix"] = p["pincode"][-2:]
    return _send(
        ctx, flow, (prefix + " " + _tr(lang, question, **values)).strip(), [*choices, "person"], decision
    )


def greeting(context: dict) -> dict:
    lang = _lang(context)
    if lang not in context.get("languages", LANGUAGES):
        return _review(context, "language_disabled")
    tone = context.get("tone")
    prefix = _tr(lang, tone) if tone in ("friendly", "formal") else ""
    return _prompt(context, {"stage": "start"}, "greeting", prefix=prefix)


def reminder(context: dict) -> str:
    if context.get("flow", {}).get("stage") in ("pending", "review", "closed"):
        return ""
    return _tr(_lang(context), "reminder")


def receipt(context: dict, action: dict) -> dict:
    """Call only after the adapter has verified the corresponding effect."""
    kind = action["kind"]
    lang = _lang(context)
    if kind == "opt_out":
        return _send(context, {"stage": "closed"}, "", [], "opt_out_synced", "OPTED_OUT")
    values = {}
    if kind == "reattempt":
        values.update(date=action["date"], slot=_tr(lang, action["slot"]))
    return _send(
        context,
        {"stage": "closed"},
        _tr(lang, f"done_{kind}", **values),
        [],
        f"verified_{kind}",
        "RESOLVED",
    )


def _policy(ctx: dict) -> list:
    return [
        ctx.get(key)
        for key in (
            "reason",
            "payment",
            "allowed_actions",
            "languages",
            "policy_version",
            "brand_version",
            "shipment_version",
        )
    ]


def _propose(ctx: dict, action: dict) -> dict:
    return _prompt(
        ctx,
        {
            "stage": "confirm",
            "proposal": action,
            "expires": time.time() + CONFIRM_TTL,
            "policy": deepcopy(_policy(ctx)),
        },
        "await_confirmation",
    )


def _confirm(ctx: dict, flow: dict) -> dict:
    action = flow["proposal"]
    kind = action["kind"]
    if flow["expires"] < time.time() or _policy(ctx) != flow["policy"] or not _allowed(ctx, kind):
        return _review(ctx, "stale_proposal")
    if kind == "reattempt" and (action["date"] not in _dates(ctx) or action["slot"] not in _slots(ctx)):
        return _review(ctx, "slot_unavailable")
    if kind == "address_update" and action["pincode"] not in _pins(ctx):
        return _review(ctx, "serviceability_changed")
    return _send(
        ctx,
        {"stage": "pending"},
        _tr(_lang(ctx), "pending"),
        [],
        "confirmed_" + kind,
        "ACTION_PENDING",
        action,
    )


def _pins(ctx: dict) -> list[str]:
    return ctx.get("demo_pins") or ctx.get("verified_pins") or []


def _retry(ctx: dict, flow: dict, reason: str, detail: str = "") -> dict:
    if flow.get("retry"):
        return _review(ctx, "unresolved_" + reason)
    return _prompt(ctx, {**flow, "retry": True}, reason, prefix=detail or _tr(_lang(ctx), "clarify"))


def _address(ctx: dict, flow: dict, raw: str) -> dict:
    stage = flow["stage"]
    if stage == "pin":
        if raw.isdecimal():
            raw = "".join(str(unicodedata.decimal(char)) for char in raw)
        if not re.fullmatch(r"[1-9][0-9]{5}", raw):
            return _retry(ctx, flow, "invalid_pin")
        if raw not in _pins(ctx):
            if ctx.get("demo_pins"):
                return _retry(
                    ctx,
                    flow,
                    "unsupported_pin",
                    _tr(_lang(ctx), "unsupported_pin", pin=ctx["demo_pins"][0]),
                )
            return _review(ctx, "serviceability_unverified")
        return _prompt(
            ctx, {"stage": "landmark", "address": flow["address"], "pincode": raw}, "pin_verified"
        )
    if (
        len(raw) > 200
        or not any(c.isalpha() for c in raw)
        or re.search(r"https?://|@|[<>]|(?:[0-9][\s-]*){7}", raw, re.IGNORECASE)
    ):
        return _retry(ctx, flow, "invalid_address_field")
    if stage == "landmark":
        if len(raw) < 3 or _norm(raw) in {"none", "na", "n/a", "unknown", "nil", "not sure"}:
            return _retry(ctx, flow, "missing_landmark")
        return _propose(
            ctx,
            {
                "kind": "address_update",
                "address": flow["address"],
                "pincode": flow["pincode"],
                "landmark": raw,
            },
        )
    pin = re.search(r"\b([1-9][0-9]{5})$", raw)
    address = raw[: pin.start()].rstrip(" ,.-") if pin else raw
    if len(address) < 8 or len(address.split()) < 2 or re.search(r"\b[0-9]{6}\b", address):
        return _retry(ctx, flow, "incomplete_address")
    next_flow = {"stage": "pin", "address": address}
    return _address(ctx, next_flow, pin[1]) if pin else _prompt(ctx, next_flow, "address_collected")


def _reason(ctx: dict) -> str:
    return str(ctx.get("reason", "")).upper().replace(" ", "_")


def decide(context: dict, text: str, *, hint: str | None = None) -> dict:
    """Pure relative to the local clock. No I/O and no mutation of caller state."""
    s = _norm(text)
    previous = _lang(context)
    flow = deepcopy(context.get("flow") or {"stage": "start"})
    stage = flow["stage"]
    if is_stop(s):
        return _send(context, {"stage": "closed"}, "", [], "opt_out", "OPTED_OUT", {"kind": "opt_out"})
    if stage in ("closed", "review", "pending"):
        state = {"closed": "CLOSED", "review": "HUMAN_REVIEW", "pending": "ACTION_PENDING"}[stage]
        return _send(context, flow, "", [], "blocked_" + stage, state)
    intent = _intent(s)
    # Names, addresses, short replies and control labels do not switch the locale.
    lang = (
        previous
        if (stage in ("address", "pin", "landmark") and intent != "language") or s in _COMMANDS
        else _detect(s, previous)
    )
    ctx = {**context, "language": lang}
    if lang not in ctx.get("languages", LANGUAGES):
        return _review(ctx, "language_disabled")
    reason = _reason(ctx)
    if reason not in _REASONS:
        return _review(ctx, "unsupported_reason")
    if intent == "person":
        return _review(ctx, "human_requested")
    if intent == "language":
        return _prompt(ctx, flow, "language_selected")
    if intent == "close" or intent == "abuse" and flow.get("retry"):
        return _send(ctx, {"stage": "closed"}, _tr(lang, "close"), [], "close_politely", "CLOSED")
    if intent == "abuse":
        return _retry(ctx, flow, "off_topic")
    if stage == "start" and reason == "CUSTOMER_DENIED" and not flow.get("recognized"):
        if intent == "yes":
            return _prompt(ctx, {"stage": "start", "recognized": True}, "order_recognized")
        return _review(ctx, "unrecognized_order")
    if stage == "confirm":
        # A correction or conflicting turn voids consent to the previous proposal.
        kind = flow["proposal"]["kind"]
        accepted = ("confirm_rto",) if kind == "rto" else ("yes", "confirm")
        if intent in accepted and not re.search(r"[?？]", text):
            return _confirm(ctx, flow)
        if intent == "change" and kind in ("address_update", "reattempt"):
            return _prompt(
                ctx, {"stage": "date" if kind == "reattempt" else "address"}, "change_requested"
            )
        return _prompt(ctx, {"stage": "start"}, "proposal_cancelled")
    if intent in ("change", "no") and stage == "start":
        return _prompt(ctx, {"stage": "start", "recognized": True}, "other_options")
    if intent in ("change", "no"):
        return _prompt(ctx, {"stage": "start"}, "choice_cancelled")
    if stage == "start" and intent == "yes":
        intent = {"ADDRESS_ISSUE": "address_update", "CUSTOMER_UNREACHABLE": "reattempt"}.get(
            reason, "unknown"
        )
    if stage == "start" and intent == "unknown" and hint in ("person", "reattempt", "address_update"):
        # Model output can ask a question or escalate. No model-selected effects.
        if hint == "person":
            return _review(ctx, "model_review")
        if _allowed(ctx, hint):
            return _prompt(
                ctx, {"stage": "date" if hint == "reattempt" else "address"}, "model_question_" + hint
            )
    if intent in ACTIONS and (stage not in ("address", "landmark") or s in _COMMANDS):
        if not _allowed(ctx, intent):
            return _review(ctx, "policy_block_" + intent)
        if intent == "prepaid":
            return _propose(ctx, {"kind": "prepaid"})
        if intent == "rto":
            return _propose(ctx, {"kind": "rto", "reason": "customer_requested"})
        if intent == "address_update":
            return _prompt(ctx, {"stage": "address"}, "address_requested")
    if stage in ("address", "pin", "landmark"):
        if (
            intent in ("yes", "confirm", "confirm_rto", "ambiguous")
            or intent in SLOTS
            or (intent in ACTIONS and intent != "address_update")
        ):
            return _retry(ctx, flow, "missing_address_field")
        return _address(ctx, flow, text.strip())
    if intent == "ambiguous":
        return _retry(ctx, flow, "ambiguous")
    day, slot = _when(s)
    if stage == "slot" and intent in SLOTS:
        day, slot = flow["date"], intent
    if day or intent == "reattempt" or stage in ("date", "slot"):
        if not _allowed(ctx, "reattempt"):
            return _review(ctx, "policy_block_reattempt")
        if day and day not in _dates(ctx):
            return _retry(ctx, {"stage": "date", "retry": flow.get("retry")}, "invalid_date")
        if day and slot:
            if slot not in _slots(ctx):
                return _retry(
                    ctx, {"stage": "slot", "date": day, "retry": flow.get("retry")}, "invalid_slot"
                )
            return _propose(ctx, {"kind": "reattempt", "date": day, "slot": slot, "timezone": ZONE})
        if day:
            return _prompt(ctx, {"stage": "slot", "date": day}, "day_selected")
        if intent == "reattempt":
            return _prompt(ctx, {"stage": "date"}, "reschedule_requested")
    return _retry(ctx, flow, "unrecognized")


# No raw strings, identifiers, numbers or user-supplied context in provider input.
# Only these fixed semantic categories can leave this process.
_SIGNALS = {
    "unavailable": r"\b(?:away|outside|busy|work|office|traveling|travelling|outstation|bahar|bahaar)\b|बाहर|வெளியே",
    "availability": r"\b(?:around|home|free|available|reach|present|ghar)\b|घर|வீடு",
    "time": r"\b(?:later|date|day|tomorrow|before|after|again|time|baad|waqt)\b|बाद|நேரம்",
    "location": r"\b(?:flat|building|street|apartment|floor|location|gate|door|gali)\b|गली|வாசல்",
    "correction": r"\b(?:changed|incorrect|wrong|missing|moved|fix|correct|badal|galat)\b|गलत|தவறு",
    "uncertainty": r"\b(?:maybe|uncertain|unsure|why|confused|question|pata nahi)\b|शायद|தெரியவில்லை",
    "messenger": r"\b(?:driver|courier|rider|executive|delivery|package|parcel)\b|पार्सल|பார்சல்",
}
_HINTS = ("person", "reattempt", "address_update", "unknown")


class IntentProvider(Protocol):
    async def infer(self, language: str, signals: list[str]) -> str: ...


class ChatCompletionProvider:
    async def infer(self, language: str, signals: list[str]) -> str:
        url = os.environ["RESCUE_MODEL_URL"]
        model = os.environ["RESCUE_MODEL_NAME"]
        key = os.environ["RESCUE_MODEL_KEY"]
        parts = urlsplit(url)
        if not (
            parts.scheme == "https"
            and parts.hostname
            and not parts.username
            and not parts.query
            and model
            and key
        ):
            raise ValueError("Invalid provider configuration")
        body = {
            "model": model,
            "temperature": 0,
            "max_tokens": 20,
            "messages": [
                {
                    "role": "system",
                    "content": "Classify delivery recovery cues. Return one label only: reattempt for scheduling, address_update for a location correction, person for help, unknown if unclear.",
                },
                {"role": "user", "content": json.dumps({"language": language, "signals": signals})},
            ],
        }
        async with httpx.AsyncClient(timeout=3.0, follow_redirects=False) as client:
            response = await client.post(url, headers={"Authorization": f"Bearer {key}"}, json=body)
            response.raise_for_status()
            return response.json()["choices"][0]["message"]["content"].strip()


async def infer_hint(context: dict, text: str, *, provider: IntentProvider | None = None) -> str | None:
    s = _norm(text)
    if (
        context.get("flow", {}).get("stage", "start") != "start"
        or _intent(s) != "unknown"
        or _reason(context) not in _REASONS - {"CUSTOMER_DENIED"}
        or _when(s)[0]
    ):
        return None
    signals = [key for key, pattern in _SIGNALS.items() if re.search(pattern, s)]
    if len(signals) < 2:
        return None
    try:
        async with asyncio.timeout(3):
            result = await (provider or ChatCompletionProvider()).infer(_lang(context), signals)
    except (httpx.HTTPError, KeyError, AttributeError, IndexError, TypeError, ValueError, TimeoutError):
        return None
    return result if result in _HINTS else None


def suggestion(context: dict) -> str:
    """An editable question for a human operator. No shipment or customer data."""
    lang = _lang(context)
    match _reason(context):
        case "ADDRESS_ISSUE":
            return (
                "Could you share the name of a building or shop near the delivery address?",
                "क्या आप पते के पास किसी इमारत या दुकान का नाम बता सकते हैं?",
                "Kya aap paas ki kisi building ya shop ka naam bata sakte hain?",
                "முகவரிக்கு அருகில் உள்ள கட்டிடம் அல்லது கடையின் பெயரைச் சொல்ல முடியுமா?",
            )[LANGUAGES.index(lang)]
        case "CUSTOMER_DENIED" | "REFUSED_DELIVERY":
            return _tr(lang, _reason(context))
        case _:
            return (
                "Which day and time would be convenient for another delivery attempt?",
                "डिलीवरी के लिए कौन सा दिन और समय सुविधाजनक होगा?",
                "Delivery ke liye kaunsa din aur time theek rahega?",
                "மீண்டும் டெலிவரி செய்ய எந்த நாளும் நேரமும் வசதியாக இருக்கும்?",
            )[LANGUAGES.index(lang)]
