package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FewShotLibraryTest {

    private FewShotLibrary library;

    @BeforeEach
    void setUp() {
        library = new FewShotLibrary(new ObjectMapper());
        library.load();
    }

    @Test
    void loadsExamples_includingEthnoEvents() {
        assertThat(library.select(Sector.EDUCATION, "fr", "BACK_TO_SCHOOL")).isNotEmpty();
        assertThat(library.select(Sector.RETAIL, "en", "HARVEST")).isNotEmpty();
        assertThat(library.select(Sector.HOSPITALITY, "camfranglais", "DIASPORA_RETURN")).isNotEmpty();
        assertThat(library.select(Sector.BANKING, "pidgin", "RAMADAN")).isNotEmpty();
    }

    @Test
    void pickBest_returnsTemplateWithPlaceholders_forBackToSchool() {
        String tpl = library.pickBest(
                Sector.EDUCATION, "fr", "BACK_TO_SCHOOL",
                Sector.BANKING, null, null);
        assertThat(tpl)
                .isNotBlank()
                .contains("[CIVILITE]")
                .contains("[SOLDE_POINTS]")
                .contains("[NOM_SECTEUR]");
    }

    @Test
    void pickBest_lowTemperature_isDeterministic() {
        String a = library.pickBest(Sector.RETAIL, "fr", "NORMAL", Sector.RETAIL, null, null, 0.1);
        String b = library.pickBest(Sector.RETAIL, "fr", "NORMAL", Sector.RETAIL, null, null, 0.1);
        assertThat(a).isEqualTo(b);
    }

    @Test
    void weightedSample_returnsOneOfCandidates() {
        var candidates = java.util.List.of("a", "b", "c");
        String picked = FewShotLibrary.weightedSample(candidates, 1.0);
        assertThat(candidates).contains(picked);
    }
}
