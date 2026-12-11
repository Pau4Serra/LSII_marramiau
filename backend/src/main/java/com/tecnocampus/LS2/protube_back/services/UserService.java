package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateUserRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.PublicUserResponseDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.UserResponseDTO;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.ChannelSubscriptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final ChannelSubscriptionRepository subscriptions;

    public UserService(UserRepository userRepository, ChannelSubscriptionRepository subscriptions) {
        this.userRepository = userRepository;
        this.subscriptions = subscriptions;
    }

    public UserResponseDTO getMe(String googleSubject) {
        User user = userRepository.findUserByGoogleSubject(googleSubject);
        if (user == null) {
            throw new NullPointerException("This user doesn't exist");
        }
        return new UserResponseDTO(
                user.getId(),
                user.getGoogleSubject(),
                user.getEmail(),
                user.getName(),
                user.getLastname(),
                user.getChannelName(),
                subscriberTotal(user),
                user.getPictureUrl(),
                user.isDark_mode()
        );
    }

    @Transactional
    public UserResponseDTO update(UUID id, UpdateUserRequestDTO updateRequest, String googleSubject) {
        User user = requireOwnedUser(id, googleSubject);
        if (updateRequest.name() != null) user.setName(updateRequest.name().strip());
        if (updateRequest.lastname() != null) user.setLastname(updateRequest.lastname().strip());
        if (updateRequest.channelName() != null) user.setChannelName(updateRequest.channelName().strip());
        userRepository.save(user);
        return new UserResponseDTO(
                id,
                user.getGoogleSubject(),
                user.getEmail(),
                user.getName(),
                user.getLastname(),
                user.getChannelName(),
                subscriberTotal(user),
                user.getPictureUrl(),
                user.isDark_mode()
        );
    }

    // OIDC contains identity claims, not YouTube channel metadata.
    public void findOrCreateFromGoogle(String sub, String email, String name, String lastname, String picture, boolean dark_mode) {
        User user = userRepository.findUserByGoogleSubject(sub);
        if(user == null) {
            User newUser = new User(
                    sub,
                    email,
                    name,
                    lastname,
                    picture,
                    dark_mode
            );
            userRepository.save(newUser);
        } else {
            user.setGoogleSubject(sub);
            user.setEmail(email);
            // Preserve editable ProTube profile, channel and subscriber count on subsequent logins.
            user.setPictureUrl(picture);
            userRepository.save(user);
        }
    }

    @Transactional
    public void changeDarkMode(UUID userId, String googleSubject) {
        User user = requireOwnedUser(userId, googleSubject);
        user.setDark_mode(!user.isDark_mode());
        userRepository.save(user);
    }

    private User requireOwnedUser(UUID userId, String googleSubject) {
        if (googleSubject == null || googleSubject.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        User user = userRepository.findById(userId)
                .filter(channel -> channel.getRemovedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (!googleSubject.equals(user.getGoogleSubject())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the profile owner can modify it");
        }
        return user;
    }

    public PublicUserResponseDTO getProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .filter(channel -> channel.getRemovedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        return new PublicUserResponseDTO(
                user.getId(),
                user.getChannelName(),
                user.getPictureUrl(),
                subscriberTotal(user)
        );
    }

    private long subscriberTotal(User user) {
        return user.getSubscribers().longValue()
                + subscriptions.countByChannel_IdAndSubscriber_RemovedAtIsNull(user.getId());
    }
}
