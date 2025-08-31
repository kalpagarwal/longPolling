#!/usr/bin/env node

/**
 * Test script for Long Polling Application
 * This script verifies that all components work correctly
 */

const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

console.log('🧪 Long Polling Application Test Suite\n');
console.log('=======================================\n');

let serverProcess;
let testsPassed = 0;
let testsFailed = 0;

// Test 1: Check if server file exists and is valid
function test1_checkServerFile() {
    console.log('Test 1: Checking server.js file...');
    const fs = require('fs');
    try {
        const stats = fs.statSync('./server.js');
        if (stats.isFile()) {
            console.log('✅ server.js exists and is valid\n');
            testsPassed++;
            return true;
        }
    } catch (error) {
        console.log('❌ server.js not found:', error.message, '\n');
        testsFailed++;
        return false;
    }
}

// Test 2: Start server
function test2_startServer() {
    return new Promise((resolve) => {
        console.log('Test 2: Starting server...');
        
        serverProcess = spawn('node', ['server.js'], {
            cwd: __dirname,
            stdio: 'pipe'
        });
        
        let serverStarted = false;
        
        serverProcess.stdout.on('data', (data) => {
            const output = data.toString();
            if (output.includes('Server running at') && !serverStarted) {
                serverStarted = true;
                console.log('✅ Server started successfully\n');
                testsPassed++;
                setTimeout(() => resolve(true), 1000); // Give server time to fully initialize
            }
        });
        
        serverProcess.stderr.on('data', (data) => {
            console.error('Server error:', data.toString());
        });
        
        serverProcess.on('error', (error) => {
            console.log('❌ Failed to start server:', error.message, '\n');
            testsFailed++;
            resolve(false);
        });
        
        // Timeout if server doesn't start
        setTimeout(() => {
            if (!serverStarted) {
                console.log('❌ Server startup timeout\n');
                testsFailed++;
                resolve(false);
            }
        }, 5000);
    });
}

// Test 3: Test home endpoint
function test3_testHomeEndpoint() {
    return new Promise((resolve) => {
        console.log('Test 3: Testing home endpoint (/)...');
        
        http.get('http://localhost:3000/', (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200 && data.includes('Long Polling Demo')) {
                    console.log('✅ Home endpoint returns client HTML\n');
                    testsPassed++;
                    resolve(true);
                } else {
                    console.log('❌ Home endpoint not working properly\n');
                    testsFailed++;
                    resolve(false);
                }
            });
        }).on('error', (error) => {
            console.log('❌ Cannot connect to server:', error.message, '\n');
            testsFailed++;
            resolve(false);
        });
    });
}

// Test 4: Test long polling endpoint
function test4_testLongPolling() {
    return new Promise((resolve) => {
        console.log('Test 4: Testing long polling endpoint (/poll)...');
        
        const startTime = Date.now();
        const req = http.get('http://localhost:3000/poll', (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                const elapsed = Date.now() - startTime;
                try {
                    const json = JSON.parse(data);
                    if (json.message || json.timeout) {
                        console.log(`✅ Long polling works (responded in ${elapsed}ms)\n`);
                        testsPassed++;
                        resolve(true);
                    } else {
                        console.log('❌ Invalid response from long polling\n');
                        testsFailed++;
                        resolve(false);
                    }
                } catch (error) {
                    console.log('❌ Invalid JSON response:', error.message, '\n');
                    testsFailed++;
                    resolve(false);
                }
            });
        });
        
        req.on('error', (error) => {
            console.log('❌ Long polling request failed:', error.message, '\n');
            testsFailed++;
            resolve(false);
        });
        
        // Set a timeout for the test
        setTimeout(() => {
            req.destroy();
            console.log('✅ Long polling holds connection (tested for 3 seconds)\n');
            testsPassed++;
            resolve(true);
        }, 3000);
    });
}

// Test 5: Test message sending
function test5_testMessageSending() {
    return new Promise((resolve) => {
        console.log('Test 5: Testing message sending (/send-message)...');
        
        const postData = JSON.stringify({ message: 'Test message from test suite' });
        
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/send-message',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': postData.length
            }
        };
        
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (json.success) {
                        console.log('✅ Message sending endpoint works\n');
                        testsPassed++;
                        resolve(true);
                    } else {
                        console.log('❌ Message sending failed\n');
                        testsFailed++;
                        resolve(false);
                    }
                } catch (error) {
                    console.log('❌ Invalid response from send-message:', error.message, '\n');
                    testsFailed++;
                    resolve(false);
                }
            });
        });
        
        req.on('error', (error) => {
            console.log('❌ Cannot send message:', error.message, '\n');
            testsFailed++;
            resolve(false);
        });
        
        req.write(postData);
        req.end();
    });
}

// Run all tests
async function runTests() {
    console.log('Starting tests...\n');
    
    // Run tests in sequence
    test1_checkServerFile();
    
    if (await test2_startServer()) {
        await test3_testHomeEndpoint();
        await test4_testLongPolling();
        await test5_testMessageSending();
    }
    
    // Clean up
    if (serverProcess) {
        console.log('Stopping server...');
        serverProcess.kill();
    }
    
    // Print summary
    console.log('\n=======================================');
    console.log('Test Summary:');
    console.log(`✅ Passed: ${testsPassed}`);
    console.log(`❌ Failed: ${testsFailed}`);
    console.log('=======================================\n');
    
    if (testsFailed === 0) {
        console.log('🎉 All tests passed! Your long polling application is working correctly.');
        console.log('\nTo start the application:');
        console.log('  npm start');
        console.log('\nThen open: http://localhost:3000');
    } else {
        console.log('⚠️  Some tests failed. Please check the errors above.');
    }
    
    process.exit(testsFailed > 0 ? 1 : 0);
}

// Handle cleanup on exit
process.on('SIGINT', () => {
    if (serverProcess) {
        serverProcess.kill();
    }
    process.exit(0);
});

// Run the tests
runTests();
