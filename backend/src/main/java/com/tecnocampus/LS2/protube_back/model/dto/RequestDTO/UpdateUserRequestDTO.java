package com.tecnocampus.LS2.protube_back.model.dto.RequestDTO;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserRequestDTO (
        @Size(max = 255) String name,
        @Size(max = 255) String lastname,
        @Size(max = 255) @Pattern(regexp = "(?s).*\\S.*", message = "Channel name must not be blank") String channelName
) {
}
