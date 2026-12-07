import type { LegalDoc } from "./types";

const doc: LegalDoc = {
  heading: "Privacy policy",
  metaTitle: "Privacy policy | Patient Nova",
  metaDescription: "Patient Nova's personal data processing policy for accounts, clinics and patients.",
  lastUpdated: "November 6, 2026",
  sections: [
    {
      id: "identity",
      title: "1. Identity and responsibilities",
      content: [
        "Patient Nova is the service operated by Juan Manuel Gallego, an individual, domiciled at Tv. 5 #75D-42, apt. 619, Medellín (Antioquia), Colombia; phone +57 304 487 3415; privacidad@patientnova.net (the “Operator”). This policy is governed by Statutory Law 1581 of 2012, Decree 1377 of 2013 (compiled in Decree 1074 of 2015) and the other Colombian rules on personal data protection.",
        "The clinic or professional identified on its booking page decides how its patients' data is processed and acts as the data controller. Patient Nova processes that data on the clinic's behalf, as a processor, to provide the contracted service.",
        "Patient Nova decides how its customers' accounts are processed and the purposes of its own service management, security and compliance described here. You can ask who takes part in each operation.",
      ],
    },
    {
      id: "data",
      title: "2. Information processed",
      content: [
        "Depending on the feature used, we process identification and contact details, appointment and request data, communication preferences, documents and clinical content that the clinic enters, and professional account data.",
        "For access and security we use the access contact, temporary codes, the session and technical data, including the IP address and the browser when they are collected for the operation or as a record of it.",
        "Clinical information and some appointment data can reveal health data, which is sensitive data under Law 1581 of 2012 and requires special protection. The portal does not let the patient view their full clinical record; requests to access it are handled with the clinic.",
      ],
    },
    {
      id: "purposes",
      title: "3. Purposes",
      content: [
        "The clinic uses the platform to manage patients, schedules, documents and clinical records, and to manage communications related to its care.",
        "When it enables the portal, the portal is used to verify the chosen contact, manage the session and authorizations, show and manage appointments and requests, and send authorized notices.",
        "Patient Nova uses the necessary data of its customers to manage accounts, provide support and fulfill the service relationship. Limited records are kept to prevent abuse, protect the system, handle rights and meet applicable obligations. We do not use clinical data for behavioral advertising and we do not sell it.",
      ],
    },
    {
      id: "authorization",
      title: "4. Authorization and voluntary use",
      content: [
        "We request authorization when it is required and explain who receives it and for what. Health data is sensitive and you are not obliged to authorize its processing.",
        "The portal is voluntary: if you do not authorize that digital processing, you can contact the clinic directly through the means published on its page to manage your appointment and care. Declining the portal must not penalize you or prevent you from requesting care through that channel.",
        "The portal authorization is not consent to medical interventions and does not authorize any use whatsoever of your clinical record. Processing that a rule requires or allows without authorization is limited to its basis and purpose.",
      ],
    },
    {
      id: "identity-minors",
      title: "5. Access, minors and representatives",
      content: [
        "A code verifies access to an email or number; on its own it does not prove identity or representation. Anyone with access to the contact used in the portal can sign in and see the associated appointments, so keep in mind who you share it with.",
        "The data of children and adolescents is processed respecting their prevailing rights and with the authorization of their legal representative, in accordance with article 7 of Law 1581 of 2012. The clinic verifies that authorization and the corresponding permissions before providing information.",
        "Let the clinic know if your contact now belongs to someone else.",
      ],
    },
    {
      id: "communications",
      title: "6. Communications and providers",
      content: [
        "To operate the service we use, depending on the features enabled: Railway and Vercel for hosting and infrastructure; Cloudflare for form protection and storage of encrypted backups; Brevo for email; Twilio for phone communications and WhatsApp; WhatsApp and the relevant Meta entities for that channel; Google for meeting features; and Sentry for limited technical diagnostics.",
        "Not all of their operations have the same role: processing on our behalf is defined by contract, and providers may carry out processing of their own under their terms and the applicable laws. Those terms do not replace our duties or those of the clinic.",
        "Messages use the contact and content needed for their delivery. The access channel is chosen among those offered; appointment notices follow the clinic's authorized route and may use email, WhatsApp or text message. WhatsApp reminders may include your name, the address and the appointment instructions. A number that was merely typed in is not used as proof of identity.",
        "A message, its sender or its preview may reveal that you have a relationship with a clinic. WhatsApp and text messages may show on the phone's lock screen, and text messages are not end-to-end encrypted. You can ask for another channel, or for the communications covered by a withdrawn authorization to stop. Do not use these channels for emergencies.",
      ],
    },
    {
      id: "international",
      title: "7. International operations",
      content: [
        "Some providers may process information outside Colombia, for example in the United States or the European Union. For each operation we determine who receives the data, for what purpose and under what conditions.",
        "Processing on the clinic's behalf is subject to the corresponding transmission agreement; processing by another controller is subject to the rules that apply to that communication or transfer. An international location does not remove confidentiality or your rights. You can request information about the recipients and the safeguards that apply to your data.",
      ],
    },
    {
      id: "security",
      title: "8. Security and documents",
      content: [
        "We apply access, authentication, validation, logging and information protection measures proportionate to the operations. Some personal and clinical fields are encrypted in the application; this does not mean that every component and provider uses the same protection, nor does it guarantee the absence of incidents.",
        "The clinic may publish an informational document through a publicly accessible link: it must not contain patient information. If you find an accessible personal document or suspicious access, let us know at privacidad@patientnova.net.",
      ],
    },
    {
      id: "cookies",
      title: "9. Cookies and local storage",
      content: [
        "The professionals' portal uses two first-party cookies necessary for authentication. The patient portal uses a single first-party session cookie, necessary to keep access, which expires with the session (currently, two hours).",
        "On public forms with anti-bot verification, the check is loaded from Cloudflare and may process the IP address and technical browser signals to tell people from automated programs. Patient Nova only receives the result.",
        "The portal stores the theme preference in the browser's local storage. We do not use third-party cookies for advertising or cross-site tracking.",
      ],
    },
    {
      id: "retention",
      title: "10. Retention and closure",
      content: [
        "The clinic defines the custody and retention of the clinical record in accordance with health regulations, including Resolution 1995 of 1999 and its amendments, such as Resolution 839 of 2017. Administrative data and records are kept for the justified purpose and applicable duties, with limited access once they are no longer used operationally.",
        "Resolved appointment requests are deleted from the operational database after 90 days. Temporary codes and sessions expire; their expiry does not automatically delete all technical records.",
        "Soft deletion hides certain records but is not the same as permanent deletion. A deletion request is assessed against the specific data and purposes. When it applies, effective deletion is carried out, including audit records, and its scope in providers and backups is managed. Backups are kept for 30 days, with use restricted to recovery, and deletions are reapplied when they are restored.",
        "Closing an account is coordinated with the clinic to preserve the information it must legally keep and avoid losing the only record.",
      ],
    },
    {
      id: "rights",
      title: "11. Rights and requests",
      content: [
        "You can know, consult, update and correct your data; ask for proof of authorization and information about its use; request full or partial revocation and deletion; and file complaints with the Superintendency of Industry and Commerce.",
        "You can request revocation or deletion at any time, without first proving a violation. If a valid legal or contractual duty prevents us from fulfilling part of it, we will explain the data, the purpose and the basis for keeping it. Revocation takes effect going forward on the processing it covers and does not automatically delete the clinical record or cancel care.",
        "Write to privacidad@patientnova.net or to the clinic identified in your portal. The clinic decides on clinical processing, and Patient Nova handles what corresponds to it, helps with execution and forwards the relevant requests. We may ask for proportionate checks of identity and representation. You do not need to keep an account active to exercise these rights.",
        "Inquiries are answered within a maximum of ten (10) business days, extendable by five (5), and claims within fifteen (15) business days, extendable by eight (8), with the reasons for the delay, in accordance with articles 14 and 15 of Law 1581 of 2012. Before going to the Superintendency, the inquiry or claim must be exhausted when the law requires it.",
        "The portal has no revocation button: we handle it through these contacts. Withdrawing from the portal or a channel does not necessarily mean cancelling your appointments; tell us the scope you want and we will coordinate its effect with the clinic. We will not reactivate a withdrawn authorization through an earlier request; returning to the portal requires a new authorization.",
      ],
    },
    {
      id: "changes",
      title: "12. Incidents and changes",
      content: [
        "If an incident occurs, we will take response measures and give the corresponding notices to the clinic, to the Superintendency of Industry and Commerce and to the affected people. You can tell us about a risk without sending full clinical records by email.",
        "We will publish changes to this policy with their date; we will report substantial changes and obtain new authorizations when appropriate. The portal may ask for a new confirmation when the version changes.",
      ],
    },
    {
      id: "contact",
      title: "13. Contact",
      content: [
        "Juan Manuel Gallego handles the Operator's privacy function at privacidad@patientnova.net, at Tv. 5 #75D-42, apt. 619, Medellín (Antioquia), Colombia, and at phone +57 304 487 3415.",
        "For account and closure matters: legal@patientnova.net. For health care and decisions about your record, also use your clinic's contact published on its portal.",
        "This policy remains available while the processing it describes continues; you can ask for the versions related to your authorization.",
      ],
    },
  ],
};

export default doc;
