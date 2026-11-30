package com.beezhub.student_accommodation.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.beezhub.student_accommodation.util.PrivacyPolicy;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * #559: each account stores the privacy policy version it accepted, and that version is the
 * policy's "Last updated" date. The text lives in the frontend and the version in the backend, so
 * this fails when one changes without the other, rather than leaving accounts recorded against the
 * wrong text.
 *
 * <p>Paths resolve from the Gradle project directory, {@code backend/}, as in
 * {@link ToolchainVersionConsistencyTest}.
 */
class PrivacyPolicyVersionConsistencyTest {

  private static final Path POLICY_PAGE = Path.of("").toAbsolutePath().getParent()
      .resolve("frontend/src/app/features/legal/privacy-policy/privacy-policy.component.html");
  private static final Pattern LAST_UPDATED = Pattern.compile("Last updated:\\s*(\\d{1,2} \\p{L}+ \\d{4})");

  @Test
  void version_matchesTheLastUpdatedDateOnThePolicyPage() throws IOException {
    assertThat(POLICY_PAGE).as("privacy policy page").exists();
    Matcher matcher = LAST_UPDATED.matcher(Files.readString(POLICY_PAGE));
    assertThat(matcher.find()).as("a \"Last updated: d MMMM yyyy\" line on the policy page").isTrue();

    LocalDate lastUpdated = LocalDate.parse(matcher.group(1), DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.ENGLISH));

    assertThat(PrivacyPolicy.VERSION)
        .as("PrivacyPolicy.VERSION must equal the page's Last updated date")
        .isEqualTo(lastUpdated.toString());
  }
}
