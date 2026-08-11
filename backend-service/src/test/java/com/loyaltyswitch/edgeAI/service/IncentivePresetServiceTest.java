package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetResponse;
import com.loyaltyswitch.edgeAI.domain.model.IncentivePreset;
import com.loyaltyswitch.edgeAI.domain.repository.IncentivePresetRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class IncentivePresetServiceTest {

    @Mock IncentivePresetRepository repository;
    @InjectMocks IncentivePresetService service;

    private IncentivePreset existing;

    @BeforeEach
    void setUp() {
        existing = new IncentivePreset();
        existing.setId(1L);
        existing.setSourceSector("RETAIL");
        existing.setTargetSector("HEALTH");
        existing.setAvailablePoints(500);
        existing.setLanguageCode("fr");
        existing.setRegion("CM");
        existing.setChannelsCsv("PUSH");
        existing.setSex("NA");
        existing.setAgeBucket("NA");
        existing.setFastMode(true);
        existing.setSkipRag(true);
        existing.setUpdatedAt(Instant.parse("2026-01-01T00:00:00Z"));
    }

    @Test
    void get_returnsExistingSingleton() {
        when(repository.findById(1L)).thenReturn(Optional.of(existing));
        IncentivePresetResponse resp = service.get();
        assertThat(resp.sourceSector()).isEqualTo("RETAIL");
        assertThat(resp.channels()).containsExactly("PUSH");
        assertThat(resp.fastMode()).isTrue();
    }

    @Test
    void update_normalizesAndForcesSkipRagWhenFastMode() {
        when(repository.findById(1L)).thenReturn(Optional.of(existing));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        IncentivePresetRequest req = new IncentivePresetRequest(
                "banking", "telco", 850, "FR", "cm",
                List.of("sms", "push"), "h", "age_26_35",
                true, false
        );
        IncentivePresetResponse resp = service.update(req);

        assertThat(resp.sourceSector()).isEqualTo("BANKING");
        assertThat(resp.targetSector()).isEqualTo("TELCO");
        assertThat(resp.languageCode()).isEqualTo("fr");
        assertThat(resp.region()).isEqualTo("CM");
        assertThat(resp.channels()).containsExactly("SMS", "PUSH");
        assertThat(resp.sex()).isEqualTo("H");
        assertThat(resp.ageBucket()).isEqualTo("AGE_26_35");
        assertThat(resp.fastMode()).isTrue();
        assertThat(resp.skipRag()).isTrue();

        ArgumentCaptor<IncentivePreset> cap = ArgumentCaptor.forClass(IncentivePreset.class);
        verify(repository).save(cap.capture());
        assertThat(cap.getValue().getChannelsCsv()).isEqualTo("SMS,PUSH");
    }

    @Test
    void update_rejectsInvalidSector() {
        // Pas de stub repository : la validation du secteur rejette avant tout accès.
        IncentivePresetRequest req = new IncentivePresetRequest(
                "CRYPTO", "HEALTH", 100, "fr", "CM",
                List.of("PUSH"), "NA", "NA", false, false
        );
        assertThatThrownBy(() -> service.update(req))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Secteur");
    }
}
