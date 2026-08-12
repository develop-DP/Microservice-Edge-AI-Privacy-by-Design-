package com.loyaltyswitch.edgeAI.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class ApiRateLimitInterceptor implements HandlerInterceptor {

    private final ApiRateLimitProperties properties;
    private final ConcurrentHashMap<String, FixedWindowCounter> counters = new ConcurrentHashMap<>();

    public ApiRateLimitInterceptor(ApiRateLimitProperties properties) {
        this.properties = properties;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        if ("/api/v1/incentive".equals(path)) {
            enforce("incentive", properties.getIncentive());
        } else if ("/api/v1/benchmark".equals(path)) {
            enforce("benchmark", properties.getBenchmark());
        }
        return true;
    }

    private void enforce(String key, ApiRateLimitProperties.EndpointLimit limit) {
        FixedWindowCounter counter = counters.computeIfAbsent(key,
                ignored -> new FixedWindowCounter(limit.getWindowMs()));
        if (!counter.tryAcquire(limit.getRequests(), limit.getWindowMs())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Rate limit exceeded for " + key + " endpoint");
        }
    }

    static final class FixedWindowCounter {
        private volatile long windowStartMs;
        private final AtomicInteger count = new AtomicInteger(0);

        FixedWindowCounter(long windowMs) {
            this.windowStartMs = now();
        }

        synchronized boolean tryAcquire(int maxRequests, long windowMs) {
            long now = now();
            if (now - windowStartMs >= windowMs) {
                windowStartMs = now;
                count.set(0);
            }
            if (count.get() >= maxRequests) {
                return false;
            }
            count.incrementAndGet();
            return true;
        }

        private static long now() {
            return System.currentTimeMillis();
        }
    }
}
