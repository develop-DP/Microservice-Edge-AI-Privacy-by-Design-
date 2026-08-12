package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.api.dto.NacamSectionDto;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Catalogue NACAM Rév.1 (INS Cameroun). Champs non spécifiés restent {@code null}.
 * Les métiers sont des types d'activité (pas de PII).
 */
@Slf4j
@Component
public class NacamCatalog {

    private final ObjectMapper objectMapper;
    private List<NacamSectionDto> sections = List.of();

    public NacamCatalog(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void load() {
        try (InputStream in = openStream()) {
            JsonNode root = objectMapper.readTree(in);
            List<NacamSectionDto> loaded = new ArrayList<>();
            for (JsonNode n : root.path("sections")) {
                loaded.add(parseSection(n));
            }
            this.sections = Collections.unmodifiableList(loaded);
            log.info("NACAM catalog loaded: {} sections", sections.size());
        } catch (Exception e) {
            log.warn("NACAM catalog unavailable: {}", e.getMessage());
            this.sections = List.of();
        }
    }

    private static InputStream openStream() throws IOException {
        ClassPathResource cp = new ClassPathResource("nacam-sectors.json");
        if (cp.exists()) {
            return cp.getInputStream();
        }
        Path[] candidates = {
                Path.of("docs/research/nacam-sectors.json"),
                Path.of("../docs/research/nacam-sectors.json"),
                Path.of("backend-service/src/main/resources/nacam-sectors.json"),
        };
        for (Path p : candidates) {
            if (Files.isRegularFile(p)) {
                return Files.newInputStream(p);
            }
        }
        throw new FileNotFoundException("nacam-sectors.json (classpath ou docs/research)");
    }

    public List<NacamSectionDto> list() {
        return sections;
    }

    public Optional<NacamSectionDto> bySection(String section) {
        if (section == null || section.isBlank()) {
            return Optional.empty();
        }
        String key = normalizeKey(section);
        return sections.stream().filter(s -> key.equals(s.section())).findFirst();
    }

    public Optional<NacamSectionDto> forEdgeiaSector(Sector sector) {
        if (sector == null) {
            return Optional.empty();
        }
        String name = sector.name();
        return sections.stream()
                .filter(s -> name.equals(s.edgeiaSector()))
                .findFirst();
    }

    /**
     * Section demandée si connue ; sinon mapping 1:1 du secteur cible ; sinon {@code null}.
     */
    public String resolveSection(String requested, Sector targetSector) {
        if (requested != null && !requested.isBlank()) {
            Optional<NacamSectionDto> found = bySection(requested);
            if (found.isEmpty()) {
                return forEdgeiaSector(targetSector).map(NacamSectionDto::section).orElse(null);
            }
            String mapped = found.get().edgeiaSector();
            if (mapped == null || targetSector == null || mapped.equals(targetSector.name())) {
                return found.get().section();
            }
            return forEdgeiaSector(targetSector).map(NacamSectionDto::section).orElse(null);
        }
        return forEdgeiaSector(targetSector).map(NacamSectionDto::section).orElse(null);
    }

    /**
     * Bloc prompt qualité : activités NACAM, jamais un métier nominatif de la personne.
     */
    public String promptContext(String nacamSection, Sector targetSector) {
        NacamSectionDto sec = bySection(nacamSection)
                .or(() -> forEdgeiaSector(targetSector))
                .orElse(null);
        if (sec == null) {
            return "";
        }
        String branches = String.join(" ; ", sec.subsectors().stream().limit(4).toList());
        String activities = String.join(", ", sec.activityTypes().stream().limit(5).toList());
        StringBuilder sb = new StringBuilder();
        sb.append("Contexte NACAM Rév.1 (activités économiques camerounaises, Zero-PII — pas un métier de la personne):\n");
        sb.append("Section ").append(sec.section());
        if (sec.nacamCodes() != null) {
            sb.append(" (codes ").append(sec.nacamCodes()).append(')');
        }
        sb.append(" — ").append(sec.label()).append('\n');
        if (!branches.isBlank()) {
            sb.append("Branches: ").append(branches).append('\n');
        }
        if (!activities.isBlank()) {
            sb.append("Types d'activité (exemples): ").append(activities).append('\n');
        }
        if (sec.edgeiaSector() == null) {
            sb.append("Pas d'enum EdgeIA 1:1 (edgeia_sector=null). Adapte le ton au secteur cible sans inventer de marque.\n");
        }
        return sb.toString();
    }

    public List<String> offerHints(Sector targetSector) {
        return forEdgeiaSector(targetSector)
                .map(s -> s.subsectors().stream().limit(2).toList())
                .orElse(List.of());
    }

    static String normalizeKey(String raw) {
        return raw.trim().toUpperCase(Locale.ROOT).replace(" ", "");
    }

    private static NacamSectionDto parseSection(JsonNode n) {
        List<String> subs = new ArrayList<>();
        for (JsonNode s : n.path("subsectors")) {
            if (s.isTextual() && !s.asText().isBlank()) {
                subs.add(s.asText());
            }
        }
        List<String> activities = new ArrayList<>();
        for (JsonNode p : n.path("professions")) {
            if (p.isTextual() && !p.asText().isBlank()) {
                activities.add(p.asText());
            }
        }
        String edgeia = n.path("edgeia_sector").isNull() || n.path("edgeia_sector").asText("").isBlank()
                ? null
                : n.path("edgeia_sector").asText();
        return new NacamSectionDto(
                n.path("section").asText(null),
                n.path("label").asText(null),
                n.path("nacam_codes").asText(null),
                List.copyOf(subs),
                List.copyOf(activities),
                edgeia,
                null
        );
    }
}
