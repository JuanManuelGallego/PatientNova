-- Why a reminder failed, as a code the Portal words in the viewer's language (`twilio:<code>`, ...).
ALTER TABLE "reminders" ADD COLUMN "errorCode" TEXT;
