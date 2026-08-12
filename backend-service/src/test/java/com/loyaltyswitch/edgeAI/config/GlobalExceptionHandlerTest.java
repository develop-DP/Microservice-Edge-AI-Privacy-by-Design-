package com.loyaltyswitch.edgeAI.config;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;

import static org.assertj.core.api.Assertions.assertThat;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void handleValidation_returnsBadRequestProblem() throws Exception {
        var target = new Object();
        var binding = new BeanPropertyBindingResult(target, "request");
        binding.addError(new FieldError("request", "userUuid", "must be a valid UUID"));
        MethodArgumentNotValidException ex = new MethodArgumentNotValidException(null, binding);

        ProblemDetail pd = handler.handleValidation(ex);

        assertThat(pd.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(pd.getTitle()).isEqualTo("Validation failed");
        assertThat(pd.getDetail()).contains("userUuid");
    }

    @Test
    void handleGeneric_hidesInternalDetails() {
        ProblemDetail pd = handler.handleGeneric(new RuntimeException("secret db url"));

        assertThat(pd.getStatus()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR.value());
        assertThat(pd.getTitle()).isEqualTo("Internal error");
        assertThat(pd.getDetail()).doesNotContain("secret");
    }
}
