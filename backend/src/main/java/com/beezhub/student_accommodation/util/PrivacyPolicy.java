package com.beezhub.student_accommodation.util;

/**
 * The privacy policy a student accepts at signup (#559).
 *
 * <p>{@link #VERSION} is the policy's "Last updated" date, and is stored with each account that
 * accepts it, so it is on record which text a student agreed to. Change it whenever the text in
 * {@code frontend/src/app/features/legal/privacy-policy/privacy-policy.component.html} changes;
 * {@code PrivacyPolicyVersionConsistencyTest} fails until the two agree.
 */
public final class PrivacyPolicy {

    /** ISO date of the policy text currently published at {@code /privacy}. */
    public static final String VERSION = "2026-11-30";

    private PrivacyPolicy() {
    }
}
