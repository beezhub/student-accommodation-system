export interface SignupData {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  /** The privacy policy tick. The backend refuses a signup without it and records when it was given. */
  acceptedPrivacyPolicy: boolean;
}
