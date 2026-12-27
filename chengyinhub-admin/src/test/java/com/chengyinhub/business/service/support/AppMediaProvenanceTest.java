package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.Test;
import java.util.HashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class AppMediaProvenanceTest {
    @Test void acceptsOnlyDeclaredTypesAndBoundedPlainFields() {
        for (String type : new String[]{"original", "licensed", "ai-generated", "public-domain", "unknown"})
            assertEquals(type, AppMediaProvenance.normalize(Map.of("sourceType", type)).get("sourceType"));
        for (Map<String,Object> invalid : java.util.List.<Map<String,Object>>of(
                Map.of(), Map.of("sourceType", "trusted"), Map.of("sourceType", 1),
                Map.of("sourceType", "original", "memberId", 8L),
                Map.of("sourceType", "original", "licenseNote", "x".repeat(2001)),
                Map.of("sourceType", "original", "attribution", Map.of("secret", "x")),
                Map.of("sourceType", "original", "aiModel", "x".repeat(101)),
                Map.of("sourceType", "original", "createdAt", "invalid"),
                Map.of("sourceType", "original", "createdAt", "0001-01-01T00:00:00Z")))
            assertThrows(ServiceException.class, () -> AppMediaProvenance.normalize(invalid));
    }

    @Test void creationTimeIsParsedAndOptionalFieldsCanBeCleared() {
        Map<String,Object> values=AppMediaProvenance.normalize(Map.of("sourceType","ai-generated",
                "licenseNote"," self checked ","createdAt","2026-11-09T00:00:00Z"));
        assertEquals("self checked",values.get("licenseNote"));
        assertEquals(java.sql.Timestamp.from(java.time.Instant.parse("2026-11-09T00:00:00Z")),values.get("sourceCreatedAt"));
        assertNull(values.get("attribution"));assertNull(values.get("aiModel"));
    }

    @Test void newUnknownAndMissingDeclarationsOnlyWarn() {
        for (Map<String,Object> row : java.util.List.<Map<String,Object>>of(
                Map.of("sourceType","unknown","licenseNote","not confirmed"),
                Map.of("sourceType","licensed"),Map.of("sourceType","original","licenseNote"," "),
                Map.of("sourceType","ai-generated"),Map.of("sourceType","public-domain"))) {
            var problem=AppMediaProvenance.publicationProblem(row);
            assertEquals("warn",problem.getLevel());
            assertEquals("ASSET_LICENSE_MISSING",problem.getCode());
            assertEquals("mediaAsset",problem.getField());
            assertEquals("素材来源或授权声明待确认",problem.getMessage());
        }
        for(String type:new String[]{"original","licensed","ai-generated","public-domain"})
            assertNull(AppMediaProvenance.publicationProblem(Map.of("sourceType",type,"licenseNote","test declaration")));
    }

    @Test void untouchedLegacyIsUnknownWithoutMutationOrRevokingExistingPublication() {
        Map<String,Object> legacy=new HashMap<>();legacy.put("id",7L);
        assertTrue(AppMediaProvenance.missing(legacy));
        assertEquals("warn",AppMediaProvenance.publicationProblem(legacy).getLevel());
        assertEquals("unknown",AppMediaProvenance.ownerView(legacy).get("sourceType"));
        assertEquals(true,AppMediaProvenance.publicView(legacy).get("sourcePendingConfirmation"));
        assertEquals(Map.of("id",7L),legacy);
    }

    @Test void newUploadAndLegacyGetTheSameWarningWithoutPrivateMetadata() throws Exception {
        Map<String,Object> row = new HashMap<>(Map.of("id",7L,"sourceType","unknown", "licenseNote","private agreement", "memberId",9L,"objectKey","private object"));
        Map<String,Object> before = new HashMap<>(row);
        var preview = AppMediaProvenance.publicationProblem(row);
        assertEquals("warn", preview.getLevel());
        String encoded = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(preview);
        assertFalse(encoded.contains("private")); assertFalse(encoded.contains("licenseNote"));
        assertFalse(encoded.contains("memberId")); assertFalse(encoded.contains("objectKey"));
        assertEquals(before, row);
        row.remove("sourceType");
        var legacy = AppMediaProvenance.publicationProblem(row);
        assertEquals(preview.getLevel(), legacy.getLevel());
        assertEquals(preview.getCode(), legacy.getCode());
        assertEquals(preview.getField(), legacy.getField());
        assertEquals(preview.getMessage(), legacy.getMessage());
    }

    @Test void publicProjectionNeverContainsPrivateDeclarationOrStorageFields() {
        Map<String,Object> row=new HashMap<>(Map.of("sourceType","ai-generated","licenseNote","private agreement",
                "attribution","Test author","aiModel","private model","objectKey","private key","memberId",9L));
        row.put("sourceCreatedAt",java.sql.Timestamp.valueOf("2026-11-09 00:00:00"));
        assertEquals(Map.of("sourceType","ai-generated","attribution","Test author","aiGenerated",true,
                "sourcePendingConfirmation",false),AppMediaProvenance.publicView(row));
        assertEquals("private agreement",AppMediaProvenance.ownerView(row).get("licenseNote"));
    }
}
