import { emailReady } from './mailer';

/** Which ways to sign in are switched on. */
export const googleReady = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
export const phoneReady = () => !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!process.env.TWILIO_VERIFY_SID;
export const signInReady = () => googleReady() || emailReady() || phoneReady();
