package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class NacamCatalogTest {

    private NacamCatalog catalog;

    @BeforeEach
    void setUp() {
        catalog = new NacamCatalog(new ObjectMapper());
        catalog.load();
    }

    @Test
    void loadsEighteenSections_andKeepsUnmappedNull() {
        assertThat(catalog.list()).hasSize(18);
        assertThat(catalog.bySection("A")).isPresent();
        assertThat(catalog.bySection("A").orElseThrow().edgeiaSector()).isNull();
        assertThat(catalog.bySection("A").orElseThrow().classeur1()).isNull();
        assertThat(catalog.forEdgeiaSector(Sector.RETAIL).orElseThrow().section()).isEqualTo("G");
        assertThat(catalog.forEdgeiaSector(Sector.HEALTH).orElseThrow().section()).isEqualTo("Q");
    }

    @Test
    void resolveSection_blankFallsBackToTargetMapping() {
        assertThat(catalog.resolveSection(null, Sector.TELCO)).isEqualTo("J");
        assertThat(catalog.resolveSection("  ", Sector.BANKING)).isEqualTo("K");
        assertThat(catalog.resolveSection("A", Sector.HEALTH)).isEqualTo("A");
        assertThat(catalog.resolveSection("G", Sector.HEALTH)).isEqualTo("Q");
    }

    @Test
    void promptContext_isZeroPiiActivityHint() {
        String hint = catalog.promptContext("G", Sector.RETAIL);
        assertThat(hint).contains("NACAM").contains("Zero-PII").contains("Commerce");
        assertThat(hint).doesNotContain("userUuid");
    }
}
