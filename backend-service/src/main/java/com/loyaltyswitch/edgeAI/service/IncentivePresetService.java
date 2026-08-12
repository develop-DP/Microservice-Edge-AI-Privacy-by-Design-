package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetResponse;
import com.loyaltyswitch.edgeAI.domain.model.IncentivePreset;
import com.loyaltyswitch.edgeAI.domain.repository.IncentivePresetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class IncentivePresetService {

    public static final long SINGLETON_ID = 1L;

    private static final Set<String> ALLOWED_SECTORS = Set.of(
            "RETAIL", "HEALTH", "TRANSPORT", "BANKING", "TELCO", "EDUCATION", "HOSPITALITY"
    );
    private static final Set<String> ALLOWED_CHANNELS = Set.of(
            "SMS", "PUSH", "EMAIL", "WHATSAPP"
    );
    private static final Set<String> ALLOWED_LANGS = Set.of(
            "fr", "en", "camfranglais", "pidgin"
    );
    private static final Set<String> ALLOWED_SEX = Set.of("H", "F", "NA");
    private static final Set<String> ALLOWED_AGE = Set.of(
            "AGE_18_25", "AGE_26_35", "AGE_36_50", "AGE_50_PLUS", "NA"
    );

    private final IncentivePresetRepository repository;

    @Transactional(readOnly = true)
    public IncentivePresetResponse get() {
        return toResponse(loadOrCreate());
    }

    @Transactional
    public IncentivePresetResponse update(IncentivePresetRequest request) {
        List<String> channels = normalizeChannels(request.channels());
        String source = normalizeSector(request.sourceSector());
        String target = normalizeSector(request.targetSector());
        String lang = normalizeLang(request.languageCode());
        String sex = normalizeEnum(request.sex(), ALLOWED_SEX, "sex");
        String age = normalizeEnum(request.ageBucket(), ALLOWED_AGE, "ageBucket");

        boolean fastMode = Boolean.TRUE.equals(request.fastMode());
        boolean skipRag = fastMode || Boolean.TRUE.equals(request.skipRag());

        IncentivePreset entity = loadOrCreate();
        entity.setSourceSector(source);
        entity.setTargetSector(target);
        entity.setAvailablePoints(request.availablePoints());
        entity.setLanguageCode(lang);
        entity.setRegion(request.region().trim().toUpperCase(Locale.ROOT));
        entity.setChannelsCsv(String.join(",", channels));
        entity.setSex(sex);
        entity.setAgeBucket(age);
        entity.setFastMode(fastMode);
        entity.setSkipRag(skipRag);
        return toResponse(repository.save(entity));
    }

    private IncentivePreset loadOrCreate() {
        return repository.findById(SINGLETON_ID).orElseGet(() -> {
            IncentivePreset seed = new IncentivePreset();
            seed.setId(SINGLETON_ID);
            seed.setSourceSector("RETAIL");
            seed.setTargetSector("HEALTH");
            seed.setAvailablePoints(500);
            seed.setLanguageCode("fr");
            seed.setRegion("CM");
            seed.setChannelsCsv("PUSH");
            seed.setSex("NA");
            seed.setAgeBucket("NA");
            seed.setFastMode(true);
            seed.setSkipRag(true);
            return repository.save(seed);
        });
    }

    private static String normalizeSector(String raw) {
        String v = raw.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_SECTORS.contains(v)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Secteur invalide : " + raw);
        }
        return v;
    }

    private static String normalizeLang(String raw) {
        String v = raw.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_LANGS.contains(v)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Langue invalide : " + raw);
        }
        return v;
    }

    private static String normalizeEnum(String raw, Set<String> allowed, String field) {
        String v = raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(v)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, field + " invalide : " + raw);
        }
        return v;
    }

    private static List<String> normalizeChannels(List<String> raw) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (String c : raw) {
            if (c == null || c.isBlank()) continue;
            String v = c.trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_CHANNELS.contains(v)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Canal invalide : " + c);
            }
            out.add(v);
        }
        if (out.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Au moins un canal requis");
        }
        return List.copyOf(out);
    }

    private static IncentivePresetResponse toResponse(IncentivePreset e) {
        List<String> channels = Arrays.stream(e.getChannelsCsv().split("[,|;]+"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(s -> s.toUpperCase(Locale.ROOT))
                .collect(Collectors.toList());
        if (channels.isEmpty()) channels = List.of("PUSH");
        return new IncentivePresetResponse(
                e.getSourceSector(),
                e.getTargetSector(),
                e.getAvailablePoints(),
                e.getLanguageCode(),
                e.getRegion(),
                channels,
                e.getSex(),
                e.getAgeBucket(),
                e.isFastMode(),
                e.isSkipRag(),
                e.getUpdatedAt()
        );
    }
}
