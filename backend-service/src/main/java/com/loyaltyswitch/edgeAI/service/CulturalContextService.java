package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.CulturalContextRequest;
import com.loyaltyswitch.edgeAI.api.dto.CulturalContextResponse;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CulturalContextService {

    private final CulturalContextRepository repository;

    public List<CulturalContextResponse> listAll() {
        LocalDate today = LocalDate.now();
        return repository.findAll().stream()
                .sorted(Comparator
                        .comparing(CulturalContext::getStartDate)
                        .thenComparing(CulturalContext::getEventName))
                .map(e -> toResponse(e, today))
                .toList();
    }

    public List<CulturalContextResponse> listActive(String region) {
        String r = (region == null || region.isBlank()) ? "CM" : region.trim();
        LocalDate today = LocalDate.now();
        return repository.findActiveEvents(today, r).stream()
                .map(e -> toResponse(e, today))
                .toList();
    }

    public CulturalContextResponse getById(Long id) {
        CulturalContext entity = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Événement introuvable"));
        return toResponse(entity, LocalDate.now());
    }

    @CacheEvict(value = "rag-context", allEntries = true)
    public CulturalContextResponse create(CulturalContextRequest request) {
        validateDates(request);
        CulturalContext entity = new CulturalContext();
        apply(entity, request);
        return toResponse(repository.save(entity), LocalDate.now());
    }

    @CacheEvict(value = "rag-context", allEntries = true)
    public CulturalContextResponse update(Long id, CulturalContextRequest request) {
        validateDates(request);
        CulturalContext entity = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Événement introuvable"));
        apply(entity, request);
        return toResponse(repository.save(entity), LocalDate.now());
    }

    @CacheEvict(value = "rag-context", allEntries = true)
    public void delete(Long id) {
        if (!repository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Événement introuvable");
        }
        repository.deleteById(id);
    }

    private static void validateDates(CulturalContextRequest request) {
        if (request.endDate().isBefore(request.startDate())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "endDate avant startDate");
        }
    }

    private static void apply(CulturalContext entity, CulturalContextRequest request) {
        entity.setEventType(request.eventType().trim().toUpperCase());
        entity.setEventName(request.eventName().trim());
        entity.setStartDate(request.startDate());
        entity.setEndDate(request.endDate());
        entity.setToneVector(request.toneVector().trim().toUpperCase());
        entity.setRegion(request.region().trim());
    }

    private static CulturalContextResponse toResponse(CulturalContext e, LocalDate today) {
        boolean active = !today.isBefore(e.getStartDate()) && !today.isAfter(e.getEndDate());
        return new CulturalContextResponse(
                e.getId(),
                e.getEventType(),
                e.getEventName(),
                e.getStartDate(),
                e.getEndDate(),
                e.getToneVector(),
                e.getRegion(),
                active
        );
    }
}
