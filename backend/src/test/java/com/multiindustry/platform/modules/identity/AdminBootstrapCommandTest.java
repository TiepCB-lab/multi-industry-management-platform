package com.multiindustry.platform.modules.identity;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.mock.env.MockEnvironment;
import com.multiindustry.platform.modules.identity.service.AdminBootstrapService;
import com.multiindustry.platform.modules.identity.service.AdminBootstrapCommand;

class AdminBootstrapCommandTest {
    @Test
    void requiresNonWebModeAndReadsPasswordFromFile(@TempDir Path directory) throws Exception {
        var bootstrap = mock(AdminBootstrapService.class);
        var context = mock(ConfigurableApplicationContext.class);
        var env = new MockEnvironment();
        var command = new AdminBootstrapCommand(bootstrap, context, env);
        assertThrows(IllegalStateException.class, () -> command.run(null));
        verifyNoInteractions(bootstrap);
        Path secret = directory.resolve("password");
        Files.writeString(secret, "temporary-test-password\n");
        env.setProperty("spring.main.web-application-type", "none");
        env.setProperty("mimp.bootstrap.username", "first-admin");
        env.setProperty("mimp.bootstrap.full-name", "First Admin");
        env.setProperty("mimp.bootstrap.password-file", secret.toString());
        command.run(null);
        verify(bootstrap).createFirstAdmin(eq("first-admin"), eq("First Admin"), eq("temporary-test-password"));
        verify(context).close();
    }
}
