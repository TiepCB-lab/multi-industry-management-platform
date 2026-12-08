package com.multiindustry.platform.modules.identity.service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "mimp.bootstrap", name = "enabled", havingValue = "true")
public class AdminBootstrapCommand implements ApplicationRunner {
    private final AdminBootstrapService bootstrap;
    private final ConfigurableApplicationContext context;
    private final Environment env;

    public AdminBootstrapCommand(AdminBootstrapService bootstrap, ConfigurableApplicationContext context, Environment env) {
        this.bootstrap = bootstrap;
        this.context = context;
        this.env = env;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!"none".equalsIgnoreCase(env.getProperty("spring.main.web-application-type"))) {
            throw new IllegalStateException("Bootstrap requires non-web mode");
        }
        String username = env.getRequiredProperty("mimp.bootstrap.username");
        String fullName = env.getRequiredProperty("mimp.bootstrap.full-name");
        Path passwordFile = Path.of(env.getRequiredProperty("mimp.bootstrap.password-file"));
        if (!Files.isRegularFile(passwordFile) || Files.size(passwordFile) > 1024) {
            throw new IllegalStateException("Bootstrap password file is unavailable or too large");
        }
        String password = Files.readString(passwordFile, StandardCharsets.UTF_8).replaceFirst("\\r?\\n$", "");
        boolean created = bootstrap.createFirstAdmin(username, fullName, password);
        System.out.println(created ? "Platform administrator created." : "Administrator already exists; no changes made.");
        context.close();
    }
}
