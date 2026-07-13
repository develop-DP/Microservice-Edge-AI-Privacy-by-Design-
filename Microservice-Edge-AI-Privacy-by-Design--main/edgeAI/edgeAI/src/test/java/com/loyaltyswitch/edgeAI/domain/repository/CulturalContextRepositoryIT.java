package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.TestcontainersConfiguration;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.AutoConfigureTestEntityManager;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.jdbc.Sql;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE) // utilise Testcontainers, pas H2
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class CulturalContextRepositoryIT {

    @Autowired
    private CulturalContextRepository repository;

    @Test
    @Sql(statements = """
        INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region)
        VALUES ('PAYDAY', 'Test Payday', '2025-01-28', '2025-01-31', 'URGENT', 'CM')
        """)
    void findActiveEvents_returnsEvent_whenDateInRange() {
        List<CulturalContext> events = repository.findActiveEvents(LocalDate.of(2025, 1, 29), "CM");
        assertThat(events).isNotEmpty();
        assertThat(events.get(0).getEventType()).isEqualTo("PAYDAY");
        assertThat(events.get(0).getToneVector()).isEqualTo("URGENT");
    }

    @Test
    @Sql(statements = """
        INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region)
        VALUES ('TONTINE', 'Test Tontine', '2025-03-19', '2025-03-20', 'FESTIVE', 'CM-YDE')
        """)
    void findActiveEvents_returnsEmpty_whenRegionDoesNotMatch() {
        // Pilier D CDC : le contexte culturel est régionalisé (Yaoundé ≠ Douala)
        List<CulturalContext> events = repository.findActiveEvents(LocalDate.of(2025, 3, 19), "CM-DLA");
        assertThat(events).isEmpty();
    }

    @Test
    @Sql(statements = """
        INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region)
        VALUES ('FUNERAL', 'Test Deuil', '2025-02-18', '2025-02-20', 'EMPATHETIC', 'CM')
        """)
    void findActiveEvents_returnsEmpty_whenDateOutOfRange() {
        List<CulturalContext> events = repository.findActiveEvents(LocalDate.of(2025, 2, 21), "CM");
        assertThat(events).isEmpty();
    }

    @Test
    @Sql(statements = """
        INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region)
        VALUES ('MARKET_DAY', 'Marché Mokolo', '2025-06-07', '2025-06-07', 'NEUTRAL', 'CM-YDE')
        """)
    void findActiveEvents_returnsToneVector_forMarketDay() {
        List<CulturalContext> events = repository.findActiveEvents(LocalDate.of(2025, 6, 7), "CM-YDE");
        assertThat(events).hasSize(1);
        assertThat(events.get(0).getToneVector()).isEqualTo("NEUTRAL");
    }
}
