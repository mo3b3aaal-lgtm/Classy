package com.teachermanager.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * One utterance of Egyptian Arabic, from the phone's own speech recogniser.
 *
 * The assistant sheet records a sentence, shows the recognised text in the input box and
 * lets the teacher edit it before sending. Nothing is sent anywhere by this plugin: it only
 * asks the recogniser the phone already has (ar-EG) and hands back the text.
 */
@CapacitorPlugin(
    name = "ClassySpeech",
    permissions = @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "audio")
)
public class SpeechInputPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private PluginCall activeCall;
    private boolean settled = true;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        boolean available;
        try {
            available = SpeechRecognizer.isRecognitionAvailable(getContext());
        } catch (Exception ignored) {
            available = false;
        }
        result.put("available", available);
        call.resolve(result);
    }

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("audio") != PermissionState.GRANTED) {
            requestPermissionForAlias("audio", call, "audioPermissionCallback");
            return;
        }
        startListening(call);
    }

    @PermissionCallback
    private void audioPermissionCallback(PluginCall call) {
        if (getPermissionState("audio") == PermissionState.GRANTED) {
            startListening(call);
        } else {
            call.reject("PERMISSION_DENIED");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopInternal();
        call.resolve();
    }

    private void startListening(final PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("UNAVAILABLE");
            return;
        }
        if (getActivity() == null) {
            call.reject("FAILED");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                releaseRecognizer();
                activeCall = call;
                settled = false;
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener() {
                    @Override
                    public void onReadyForSpeech(Bundle params) { }

                    @Override
                    public void onBeginningOfSpeech() { }

                    @Override
                    public void onRmsChanged(float rmsdB) { }

                    @Override
                    public void onBufferReceived(byte[] buffer) { }

                    @Override
                    public void onEndOfSpeech() { }

                    @Override
                    public void onError(int error) {
                        failWith(errorCode(error));
                    }

                    @Override
                    public void onResults(Bundle results) {
                        ArrayList<String> matches = results == null
                            ? null
                            : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String best = matches != null && !matches.isEmpty() ? matches.get(0) : "";
                        if (best == null || best.trim().isEmpty()) {
                            failWith("NO_MATCH");
                            return;
                        }
                        succeedWith(best.trim());
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) { }

                    @Override
                    public void onEvent(int eventType, Bundle params) { }
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-EG");
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                recognizer.startListening(intent);
            } catch (Exception e) {
                failWith("FAILED");
            }
        });
    }

    private void succeedWith(String text) {
        if (settled) return;
        settled = true;
        PluginCall call = activeCall;
        activeCall = null;
        releaseRecognizer();
        if (call == null) return;
        JSObject result = new JSObject();
        result.put("text", text);
        call.resolve(result);
    }

    private void failWith(String code) {
        if (settled) return;
        settled = true;
        PluginCall call = activeCall;
        activeCall = null;
        releaseRecognizer();
        if (call == null) return;
        call.reject(code);
    }

    private String errorCode(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "FAILED";
            case SpeechRecognizer.ERROR_CLIENT:
                return "FAILED";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "PERMISSION_DENIED";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "NETWORK";
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "NO_MATCH";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "BUSY";
            case SpeechRecognizer.ERROR_SERVER:
                return "NETWORK";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "SPEECH_TIMEOUT";
            default:
                return "FAILED";
        }
    }

    private void stopInternal() {
        final SpeechRecognizer current = recognizer;
        if (current == null) return;
        try {
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        current.stopListening();
                    } catch (Exception ignored) { }
                });
            }
        } catch (Exception ignored) { }
    }

    private void releaseRecognizer() {
        final SpeechRecognizer current = recognizer;
        recognizer = null;
        if (current == null) return;
        try {
            current.setRecognitionListener(null);
            current.destroy();
        } catch (Exception ignored) { }
    }

    @Override
    protected void handleOnDestroy() {
        if (!settled && activeCall != null) {
            settled = true;
            activeCall.reject("FAILED");
            activeCall = null;
        }
        releaseRecognizer();
        super.handleOnDestroy();
    }
}
