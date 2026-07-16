package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.CulturalContextRequest;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CulturalContextServiceTest {

    @Mock CulturalContextRepository repository;
    @InjectMocks CulturalContextService service;

    private com.loyaltyswitch.edgeAI.domain.model.CulturalContext sample;

    @BeforeEach
    void setUp() {
        sample = new com.loyaltyswitch.edgeAI.domain.model.CulturalContext();
        sample.setId(1L);
        sample.setEventType("PAYDAY");
        sample.setEventName("Fin de mois");
        sample.setStartDate(LocalDate.now().minusDays(1));
        sample.setEndDate(LocalDate.now().plusDays(1));
        sample.setToneVector("URGENT");
        sample.setRegion("CM");
    }

    @Test
    void listAll_mapsActiveFlag() {
        when(repository.findAll()).thenReturn(List.of(sample));
        var list = service.listAll();
        assertThat(list).hasSize(1);
        assertThat(list.getFirst().activeToday()).isTrue();
        assertThat(list.getFirst().eventType()).isEqualTo("PAYDAY");
    }

    @Test
    void create_persistsNormalizedFields() {
        when(repository.save(any())).thenAnswer(inv -> {
            var e = inv.getArgument(0, com.loyaltyswitch.edgeAI.domain.model.CulturalContext.class);
            e.setId(42L);
            return e;
        });

        var req = new CulturalContextRequest(
                "tontine",
                "  Tontine test  ",
                LocalDate.of(2026, 7, 1),
                LocalDate.of(2026, 7, 2),
                "FESTIVE",
                "CM-YDE"
        );
        var resp = service.create(req);
        assertThat(resp.id()).isEqualTo(42L);
        assertThat(resp.eventType()).isEqualTo("TONTINE");
        assertThat(resp.eventName()).isEqualTo("Tontine test");

        ArgumentCaptor<com.loyaltyswitch.edgeAI.domain.model.CulturalContext> cap =
                ArgumentCaptor.forClass(com.loyaltyswitch.edgeAI.domain.model.CulturalContext.class);
        verify(repository).save(cap.capture());
        assertThat(cap.getValue().getEventType()).isEqualTo("TONTINE");
    }

    @Test
    void create_rejectsInvertedDates() {
        var req = new CulturalContextRequest(
                "PAYDAY", "x",
                LocalDate.of(2026, 7, 10),
                LocalDate.of(2026, 7, 1),
                "NEUTRAL", "CM"
        );
        assertThatThrownBy(() -> service.create(req))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void getById_notFound() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getById(99L))
                .isInstanceOf(ResponseStatusException.class);
    }
}
