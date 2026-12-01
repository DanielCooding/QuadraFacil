package br.com.quadrafacil.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;

public record ReservaRequest(@NotNull Long clienteId, @NotNull Long quadraId,
                             @NotNull OffsetDateTime inicio, @NotNull OffsetDateTime fim) {
    private static final DateTimeFormatter FORMATO_BR = DateTimeFormatter.ofPattern("dd/MM/uuuu HH:mm")
            .withResolverStyle(ResolverStyle.STRICT);
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public static ReservaRequest deJson(@JsonProperty("clienteId") Long clienteId,
            @JsonProperty("quadraId") Long quadraId, @JsonProperty("inicio") String inicio,
            @JsonProperty("fim") String fim) {
        return new ReservaRequest(clienteId, quadraId, interpretar(inicio), interpretar(fim));
    }

    private static OffsetDateTime interpretar(String dataHora) {
        if (dataHora == null) return null;
        if (dataHora.contains("/")) {
            return LocalDateTime.parse(dataHora, FORMATO_BR).atZone(BRASILIA).toOffsetDateTime();
        }
        return OffsetDateTime.parse(dataHora);
    }
}
