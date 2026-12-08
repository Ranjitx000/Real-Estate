import twilio from "twilio";
import dotenv from "dotenv";

dotenv.config();

export const sendOtpSMS = async (phone, otp) => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_PHONE;

  if (!sid || !token || !fromNumber) {
    throw new Error("Twilio credentials or sender phone number are not configured.");
  }

  const client = twilio(sid, token);
  await client.messages.create({
    body: `Your password reset OTP is ${otp}`,
    from: fromNumber,
    to: phone,
  });
};
