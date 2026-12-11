import { StudentResponse } from '../models/student.model';

const REQUIRED: [keyof StudentResponse, string][] = [
  ['studentNumber', 'Student number'],
  ['phoneNumber', 'Phone number'],
  ['dateOfBirth', 'Date of birth'],
  ['gender', 'Gender'],
  ['emergencyContactName', 'Emergency contact name'],
  ['emergencyContactPhone', 'Emergency contact phone'],
];

/**
 * The details a student must add before applying, empty when none are missing. Same list as
 * ApplicantProfileCheck on the server, which still has the final say: change both together (#592).
 */
export function missingProfileDetails(profile: StudentResponse): string[] {
  return REQUIRED.filter(([field]) => !String(profile[field] ?? '').trim()).map(
    ([, label]) => label
  );
}
